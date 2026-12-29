const slidingBuckets = new Map();
const tokenBuckets = new Map();

const rateLimitStats = {
  totalRequests: 0,
  allowedRequests: 0,
  throttledRequests: 0,
  blockedRequests: 0,
  recentEvents: [],
};

const recordRateLimitEvent = (event) => {
  rateLimitStats.recentEvents.unshift({
    ...event,
    timestamp: new Date().toISOString(),
  });
  if (rateLimitStats.recentEvents.length > 30) {
    rateLimitStats.recentEvents.length = 30;
  }
};

// Periodic cleanup to avoid unbounded memory growth
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of slidingBuckets.entries()) {
    if (entry.resetAt <= now) {
      slidingBuckets.delete(key);
    }
  }
  for (const [key, entry] of tokenBuckets.entries()) {
    if (now - entry.lastRefillAt > 15 * 60 * 1000) {
      tokenBuckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

const extractClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
  req.socket?.remoteAddress ||
  'unknown';

const extractClientBucketKey = (req) => {
  const ip = extractClientIp(req);
  const authHeader = req.headers?.authorization || '';
  const cookieHeader = req.headers?.cookie || '';
  const sessionToken =
    (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '') ||
    (cookieHeader.match(/miniload_session=([^;]+)/)?.[1] || '');

  if (sessionToken && sessionToken.length >= 16) {
    // Use last 16 chars of signed JWT signature as a stable, non-sensitive per-session bucket key
    return `sess:${sessionToken.slice(-16)}`;
  }
  return `ip:${ip}`;
};

/**
 * Sliding-Window Counter Rate Limiter
 * Approximates exact sliding window using weighted overlap between previous and current windows
 * to eliminate boundary burst spikes while using O(1) memory per client.
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 60,
  keyPrefix = 'api',
  message = 'Too many requests. Please try again later.',
} = {}) => {
  return (req, res, next) => {
    const clientKey = extractClientBucketKey(req);
    const key = `${keyPrefix}:${clientKey}`;
    const now = Date.now();

    rateLimitStats.totalRequests += 1;

    let entry = slidingBuckets.get(key);
    if (!entry) {
      entry = {
        prevCount: 0,
        currCount: 0,
        windowStart: now,
        resetAt: now + windowMs,
      };
      slidingBuckets.set(key, entry);
    } else if (now >= entry.windowStart + windowMs) {
      const windowsElapsed = Math.floor((now - entry.windowStart) / windowMs);
      entry.prevCount = windowsElapsed === 1 ? entry.currCount : 0;
      entry.currCount = 0;
      entry.windowStart = now;
      entry.resetAt = now + windowMs;
    }

    const elapsedInWindow = now - entry.windowStart;
    const prevWeight = Math.max(0, (windowMs - elapsedInWindow) / windowMs);
    const weightedCount = entry.prevCount * prevWeight + entry.currCount;

    if (weightedCount + 1 > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      rateLimitStats.blockedRequests += 1;
      recordRateLimitEvent({
        policy: keyPrefix,
        algorithm: 'sliding_window',
        action: 'blocked_429',
        path: req.originalUrl,
        remaining: 0,
        retryAfterSec,
      });

      res.setHeader('X-RateLimit-Algorithm', 'sliding-window-counter');
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        message,
        rateLimit: {
          algorithm: 'sliding-window-counter',
          limit: max,
          remaining: 0,
          retryAfterSec,
        },
      });
    }

    entry.currCount += 1;
    rateLimitStats.allowedRequests += 1;
    const remaining = Math.max(0, Math.floor(max - (weightedCount + 1)));

    res.setHeader('X-RateLimit-Algorithm', 'sliding-window-counter');
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
    next();
  };
};

/**
 * Token Bucket API Throttler + Rate Limiter
 * Allows controlled short bursts up to `capacity`, refills smoothly at `refillRatePerSec`,
 * applies soft throttling delay when tokens drop low, and rejects with HTTP 429 when empty.
 */
export const createTokenBucketThrottler = ({
  capacity = 6,
  refillRatePerSec = 0.5,
  softThrottleThreshold = 2,
  softThrottleDelayMs = 180,
  keyPrefix = 'throttle',
  message = 'API throttle limit exceeded. Token bucket exhausted.',
} = {}) => {
  return (req, res, next) => {
    const ip = extractClientIp(req);
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();

    rateLimitStats.totalRequests += 1;

    let bucket = tokenBuckets.get(key);
    if (!bucket) {
      bucket = {
        tokens: capacity,
        lastRefillAt: now,
      };
      tokenBuckets.set(key, bucket);
    } else {
      const elapsedSec = Math.max(0, (now - bucket.lastRefillAt) / 1000);
      bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * refillRatePerSec);
      bucket.lastRefillAt = now;
    }

    if (bucket.tokens < 1) {
      const tokensNeeded = 1 - bucket.tokens;
      const retryAfterSec = Math.max(1, Math.ceil(tokensNeeded / refillRatePerSec));
      rateLimitStats.blockedRequests += 1;
      recordRateLimitEvent({
        policy: keyPrefix,
        algorithm: 'token_bucket',
        action: 'blocked_429',
        path: req.originalUrl,
        remaining: 0,
        retryAfterSec,
      });

      res.setHeader('X-RateLimit-Algorithm', 'token-bucket');
      res.setHeader('X-RateLimit-Limit', String(capacity));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Refill-Rate', `${refillRatePerSec}/s`);
      res.setHeader('Retry-After', String(retryAfterSec));

      return res.status(429).json({
        message,
        rateLimit: {
          algorithm: 'token-bucket',
          capacity,
          tokensRemaining: 0,
          refillRatePerSec,
          retryAfterSec,
          throttledDelayMs: 0,
        },
      });
    }

    bucket.tokens -= 1;
    const remaining = Math.floor(bucket.tokens);
    const shouldThrottle = remaining < softThrottleThreshold;
    const delayMs = shouldThrottle ? softThrottleDelayMs : 0;

    res.setHeader('X-RateLimit-Algorithm', 'token-bucket');
    res.setHeader('X-RateLimit-Limit', String(capacity));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Refill-Rate', `${refillRatePerSec}/s`);
    res.setHeader('X-Throttle-Delay-Ms', String(delayMs));

    req.tokenBucketState = {
      algorithm: 'token-bucket',
      capacity,
      tokensRemaining: Number(bucket.tokens.toFixed(2)),
      refillRatePerSec,
      throttled: shouldThrottle,
      throttledDelayMs: delayMs,
    };

    if (shouldThrottle) {
      rateLimitStats.throttledRequests += 1;
      recordRateLimitEvent({
        policy: keyPrefix,
        algorithm: 'token_bucket',
        action: 'soft_throttled',
        path: req.originalUrl,
        remaining,
        delayMs,
      });
      setTimeout(() => next(), delayMs);
      return;
    }

    rateLimitStats.allowedRequests += 1;
    recordRateLimitEvent({
      policy: keyPrefix,
      algorithm: 'token_bucket',
      action: 'allowed',
      path: req.originalUrl,
      remaining,
    });
    next();
  };
};

export const resetTokenBucketForIp = (req, keyPrefix = 'probe') => {
  const ip = extractClientIp(req);
  tokenBuckets.delete(`${keyPrefix}:${ip}`);
};

export const getRateLimitMetrics = () => ({
  activeSlidingKeys: slidingBuckets.size,
  activeTokenBuckets: tokenBuckets.size,
  totalRequests: rateLimitStats.totalRequests,
  allowedRequests: rateLimitStats.allowedRequests,
  throttledRequests: rateLimitStats.throttledRequests,
  blockedRequests: rateLimitStats.blockedRequests,
  recentEvents: rateLimitStats.recentEvents.slice(0, 12),
});

export const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.removeHeader('X-Powered-By');
  next();
};
