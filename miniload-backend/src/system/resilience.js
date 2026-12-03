/**
 * Fault Tolerance & Resilience Primitives
 * - Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN)
 * - Exponential Backoff with Full Jitter Retry
 * - Bulkhead Concurrency Isolation
 */

export class CircuitBreaker {
  constructor({
    name = 'upstream',
    failureThreshold = 3,
    cooldownMs = 10000,
    halfOpenMaxSuccesses = 2,
  } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
    this.halfOpenMaxSuccesses = halfOpenMaxSuccesses;

    this.state = 'CLOSED';
    this.failureCount = 0;
    this.halfOpenSuccesses = 0;
    this.totalCalls = 0;
    this.totalFailures = 0;
    this.totalRejected = 0;
    this.openedAt = null;
    this.history = [];
  }

  _recordTransition(from, to, reason) {
    this.history.unshift({
      from,
      to,
      reason,
      at: new Date().toISOString(),
    });
    if (this.history.length > 20) this.history.length = 20;
  }

  _evaluateHalfOpenTransition() {
    if (
      this.state === 'OPEN' &&
      this.openedAt &&
      Date.now() - this.openedAt >= this.cooldownMs
    ) {
      this._recordTransition('OPEN', 'HALF_OPEN', 'Cooldown elapsed — probing upstream');
      this.state = 'HALF_OPEN';
      this.halfOpenSuccesses = 0;
    }
  }

  async execute(fn, fallback = null) {
    this._evaluateHalfOpenTransition();
    this.totalCalls += 1;

    if (this.state === 'OPEN') {
      this.totalRejected += 1;
      if (typeof fallback === 'function') {
        return {
          ok: false,
          usedFallback: true,
          circuitState: this.state,
          data: await fallback(),
        };
      }
      const err = new Error(`CircuitBreaker [${this.name}] is OPEN — failing fast`);
      err.code = 'CIRCUIT_OPEN';
      throw err;
    }

    try {
      const data = await fn();
      this._onSuccess();
      return { ok: true, usedFallback: false, circuitState: this.state, data };
    } catch (error) {
      this._onFailure(error?.message || 'Upstream error');
      if (typeof fallback === 'function') {
        return {
          ok: false,
          usedFallback: true,
          circuitState: this.state,
          error: error?.message || 'Upstream failure',
          data: await fallback(),
        };
      }
      throw error;
    }
  }

  _onSuccess() {
    if (this.state === 'HALF_OPEN') {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenMaxSuccesses) {
        this._recordTransition('HALF_OPEN', 'CLOSED', 'Recovery probe succeeded');
        this.state = 'CLOSED';
        this.failureCount = 0;
        this.openedAt = null;
      }
    } else {
      this.failureCount = 0;
    }
  }

  _onFailure(reason) {
    this.totalFailures += 1;
    this.failureCount += 1;

    if (this.state === 'HALF_OPEN') {
      this._recordTransition('HALF_OPEN', 'OPEN', `Probe failed: ${reason}`);
      this.state = 'OPEN';
      this.openedAt = Date.now();
      return;
    }

    if (this.failureCount >= this.failureThreshold) {
      this._recordTransition(
        'CLOSED',
        'OPEN',
        `Failure threshold reached (${this.failureCount}/${this.failureThreshold}): ${reason}`
      );
      this.state = 'OPEN';
      this.openedAt = Date.now();
    }
  }

  reset() {
    const prev = this.state;
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.halfOpenSuccesses = 0;
    this.openedAt = null;
    if (prev !== 'CLOSED') {
      this._recordTransition(prev, 'CLOSED', 'Manual operator reset');
    }
  }

  getSnapshot() {
    this._evaluateHalfOpenTransition();
    const cooldownRemainingMs =
      this.state === 'OPEN' && this.openedAt
        ? Math.max(0, this.cooldownMs - (Date.now() - this.openedAt))
        : 0;

    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      failureThreshold: this.failureThreshold,
      cooldownMs: this.cooldownMs,
      cooldownRemainingMs,
      halfOpenSuccesses: this.halfOpenSuccesses,
      halfOpenMaxSuccesses: this.halfOpenMaxSuccesses,
      totalCalls: this.totalCalls,
      totalFailures: this.totalFailures,
      totalRejected: this.totalRejected,
      history: this.history.slice(0, 8),
    };
  }
}

/**
 * Exponential Backoff with Full Jitter
 */
export const withRetry = async (
  fn,
  { maxRetries = 3, baseDelayMs = 100, maxDelayMs = 2000 } = {}
) => {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt === maxRetries) break;
      const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const jitterDelay = Math.floor(Math.random() * cap);
      await new Promise((resolve) => setTimeout(resolve, jitterDelay));
    }
  }
  throw lastError;
};

/**
 * Bulkhead Isolation — bounds max concurrent calls to protect event loop & DB pool
 */
export class Bulkhead {
  constructor({ name = 'default', maxConcurrent = 10, maxQueue = 20 } = {}) {
    this.name = name;
    this.maxConcurrent = maxConcurrent;
    this.maxQueue = maxQueue;
    this.active = 0;
    this.queue = [];
    this.rejected = 0;
  }

  async run(fn) {
    if (this.active >= this.maxConcurrent) {
      if (this.queue.length >= this.maxQueue) {
        this.rejected += 1;
        const err = new Error(`Bulkhead [${this.name}] saturated`);
        err.code = 'BULKHEAD_FULL';
        throw err;
      }
      await new Promise((resolve) => this.queue.push(resolve));
    }

    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }

  getSnapshot() {
    return {
      name: this.name,
      active: this.active,
      maxConcurrent: this.maxConcurrent,
      queued: this.queue.length,
      maxQueue: this.maxQueue,
      rejected: this.rejected,
    };
  }
}

// Production circuit breakers & bulkheads
export const geocodingBreaker = new CircuitBreaker({
  name: 'geocoding-upstream',
  failureThreshold: 4,
  cooldownMs: 15000,
  halfOpenMaxSuccesses: 2,
});

export const sandboxBreaker = new CircuitBreaker({
  name: 'payment-dispatch-sandbox',
  failureThreshold: 3,
  cooldownMs: 8000,
  halfOpenMaxSuccesses: 2,
});

export const routingBulkhead = new Bulkhead({
  name: 'osrm-routing-pool',
  maxConcurrent: 8,
  maxQueue: 16,
});
