import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createTokenBucketThrottler,
  getRateLimitMetrics,
  resetTokenBucketForIp,
} from '../middlewares/securityMiddleware.js';
import {
  dispatchRequest,
  getLoadBalancerSnapshot,
  setLoadBalancerAlgorithm,
  toggleNodeHealth,
} from '../system/loadBalancer.js';
import {
  geocodingBreaker,
  routingBulkhead,
  sandboxBreaker,
  withRetry,
} from '../system/resilience.js';
import {
  getDbOptimizationSnapshot,
  runNPlusOneBenchmark,
} from '../system/dbOptimizer.js';
import {
  findNearbyDriversByGeohash,
  getGeoIndexStats,
} from '../system/geoGridIndex.js';
import { runMongoAggregationPipeline } from '../system/mongoPipelineEngine.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

// Strictly allowlisted DevOps/Infra files — prevents any path traversal
const ARTIFACT_ALLOWLIST = {
  dockerfile: {
    title: 'Multi-Stage Dockerfile',
    category: 'Docker',
    relPath: 'Dockerfile',
    language: 'dockerfile',
  },
  dockerCompose: {
    title: 'Docker Compose & Isolated Networks',
    category: 'Docker',
    relPath: 'docker-compose.yml',
    language: 'yaml',
  },
  jenkinsfile: {
    title: 'Jenkins CI/CD Pipeline (Jenkinsfile)',
    category: 'CI/CD',
    relPath: 'Jenkinsfile',
    language: 'groovy',
  },
  nginxLb: {
    title: 'NGINX Layer-7 Load Balancer & Sticky WS',
    category: 'Load Balancer',
    relPath: 'infra/nginx/load-balancer.conf',
    language: 'nginx',
  },
  k8sDeployment: {
    title: 'Kubernetes Deployment & Rolling Probes',
    category: 'Kubernetes',
    relPath: 'infra/k8s/deployment.yaml',
    language: 'yaml',
  },
  k8sHpa: {
    title: 'Kubernetes HorizontalPodAutoscaler (HPA)',
    category: 'Kubernetes',
    relPath: 'infra/k8s/hpa.yaml',
    language: 'yaml',
  },
  k8sIngressRateLimit: {
    title: 'Kubernetes Ingress & Edge Rate Limiting',
    category: 'Kubernetes',
    relPath: 'infra/k8s/ingress-ratelimit.yaml',
    language: 'yaml',
  },
};

const emitSystemEvent = (req, payload) => {
  const io = req.app.get('io');
  if (io) {
    io.of('/system').emit('system:event', {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }
};

// Dedicated live Token Bucket throttler for interactive rate-limit testing
const probeThrottler = createTokenBucketThrottler({
  capacity: 5,
  refillRatePerSec: 0.4, // 1 token every 2.5s so users can trigger soft-throttle & 429 easily
  softThrottleThreshold: 2,
  softThrottleDelayMs: 220,
  keyPrefix: 'probe',
  message: 'Token bucket empty — request rejected with HTTP 429 Too Many Requests.',
});

// 1. Live System Architecture & Runtime Telemetry Overview
router.get('/overview', (req, res) => {
  const io = req.app.get('io');
  const socketStats = req.app.get('getSocketStats')?.() || {
    mainNamespaceClients: 0,
    systemNamespaceClients: 0,
    activeRooms: [],
    transports: { websocket: 0, polling: 0 },
  };

  res.json({
    service: 'miniload-platform',
    nodeVersion: process.version,
    uptimeSec: Math.floor(process.uptime()),
    memoryMb: {
      rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
      heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
    },
    sockets: socketStats,
    loadBalancer: getLoadBalancerSnapshot(),
    rateLimiting: getRateLimitMetrics(),
    resilience: {
      geocodingBreaker: geocodingBreaker.getSnapshot(),
      sandboxBreaker: sandboxBreaker.getSnapshot(),
      routingBulkhead: routingBulkhead.getSnapshot(),
    },
    database: getDbOptimizationSnapshot(),
    geoIndex: getGeoIndexStats(),
    realtimeConnected: Boolean(io),
  });
});

// 2. Load Balancer Interactive Dispatch & Failover Control
router.post('/load-balancer/dispatch', (req, res) => {
  const { clientIp, path: reqPath, algorithm, burstCount = 1 } = req.body || {};
  const count = Math.max(1, Math.min(10, Number(burstCount) || 1));

  try {
    if (algorithm) {
      setLoadBalancerAlgorithm(algorithm);
    }
    const results = [];
    for (let i = 0; i < count; i += 1) {
      const ip =
        clientIp ||
        `192.168.${(i % 4) + 1}.${10 + Math.floor(Math.random() * 200)}`;
      results.push(
        dispatchRequest({
          clientIp: ip,
          path: typeof reqPath === 'string' && reqPath.startsWith('/') ? reqPath : '/api/bookings',
        })
      );
    }

    emitSystemEvent(req, {
      type: 'load_balancer',
      summary: `Dispatched ${count} req(s) via ${getLoadBalancerSnapshot().algorithm} -> ${results[results.length - 1]?.targetNode || '503'}`,
    });

    return res.json({
      dispatches: results,
      snapshot: getLoadBalancerSnapshot(),
    });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

router.post('/load-balancer/config', (req, res) => {
  const { algorithm, nodeId, healthy } = req.body || {};
  try {
    if (algorithm) {
      setLoadBalancerAlgorithm(algorithm);
    }
    if (nodeId && typeof healthy === 'boolean') {
      const updated = toggleNodeHealth(nodeId, healthy);
      if (!updated) {
        return res.status(404).json({ message: 'Upstream node not found' });
      }
      emitSystemEvent(req, {
        type: 'failover',
        summary: `Pod ${nodeId} marked ${healthy ? 'HEALTHY' : 'UNHEALTHY (failover active)'}`,
      });
    }
    return res.json({ snapshot: getLoadBalancerSnapshot() });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// 3. Rate Limiting & API Throttling Live Probe
router.post('/ratelimit/probe', probeThrottler, (req, res) => {
  emitSystemEvent(req, {
    type: 'rate_limit',
    summary: req.tokenBucketState?.throttled
      ? `API Throttled (${req.tokenBucketState.throttledDelayMs}ms delay, ${req.tokenBucketState.tokensRemaining} tokens left)`
      : `API Request allowed (${req.tokenBucketState?.tokensRemaining} tokens left)`,
  });

  res.json({
    ok: true,
    status: req.tokenBucketState?.throttled ? 'throttled_200' : 'allowed_200',
    tokenBucket: req.tokenBucketState,
    metrics: getRateLimitMetrics(),
  });
});

router.post('/ratelimit/reset', (req, res) => {
  resetTokenBucketForIp(req, 'probe');
  res.json({ ok: true, message: 'Token bucket refilled to full capacity (5 tokens).' });
});

// 4. Fault Tolerance: Circuit Breaker + Retry + Fallback Live Lab
router.post('/resilience/circuit-breaker', async (req, res) => {
  const { action = 'succeed' } = req.body || {};

  if (action === 'reset') {
    sandboxBreaker.reset();
    emitSystemEvent(req, {
      type: 'circuit_breaker',
      summary: 'Sandbox Circuit Breaker manually reset to CLOSED',
    });
    return res.json({
      action: 'reset',
      result: { ok: true, circuitState: sandboxBreaker.state },
      snapshot: sandboxBreaker.getSnapshot(),
    });
  }

  const shouldFail = action === 'fail';
  const result = await sandboxBreaker.execute(
    async () => {
      if (shouldFail) {
        throw new Error('Simulated upstream timeout (504 Gateway Timeout)');
      }
      // Demonstrate retry helper on transient recovery
      return withRetry(
        async () => ({
          upstream: 'dispatch-pricing-service',
          latencyMs: 14,
          quoteId: `qt_${Date.now().toString(36)}`,
        }),
        { maxRetries: 1, baseDelayMs: 40 }
      );
    },
    async () => ({
      upstream: 'local-cache-fallback',
      degradedMode: true,
      note: 'Served cached tariff table while upstream circuit is OPEN',
    })
  );

  emitSystemEvent(req, {
    type: 'circuit_breaker',
    summary: `Circuit Breaker [${sandboxBreaker.state}] — ${result.usedFallback ? 'Served fallback' : 'Upstream succeeded'}`,
  });

  return res.json({
    action,
    result,
    snapshot: sandboxBreaker.getSnapshot(),
  });
});

// 5. Database Optimization & N+1 Query Benchmark
router.post('/db/n-plus-one-demo', async (req, res) => {
  try {
    const sampleSize = Number(req.body?.sampleSize) || 12;
    const benchmark = await runNPlusOneBenchmark(sampleSize);
    emitSystemEvent(req, {
      type: 'db_benchmark',
      summary: `N+1 Demo: ${benchmark.naive.queryCount} queries -> ${benchmark.optimized.queryCount} queries (${benchmark.impact.queriesReducedPct}% fewer)`,
    });
    return res.json({
      benchmark,
      dbSnapshot: getDbOptimizationSnapshot(),
    });
  } catch (err) {
    console.error('DB benchmark error:', err);
    return res.status(500).json({ message: 'Failed to run N+1 query benchmark' });
  }
});

// 6. MongoDB Indexing & Aggregation Pipeline Runner
router.post('/mongo/pipeline', async (req, res) => {
  try {
    const { preset, statusFilter, useIndex = true } = req.body || {};
    const report = await runMongoAggregationPipeline({
      preset,
      statusFilter,
      useIndex: Boolean(useIndex),
    });
    emitSystemEvent(req, {
      type: 'mongo_pipeline',
      summary: `Mongo Pipeline (${report.preset}) via ${report.explainPlan.winningPlan}`,
    });
    return res.json(report);
  } catch (err) {
    console.error('Mongo pipeline error:', err);
    return res.status(500).json({ message: 'Failed to execute aggregation pipeline' });
  }
});

// 7. Scalable Mapping — Geohash Spatial Index Nearby Drivers
router.get('/geo/nearby', (req, res) => {
  try {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : 28.6139;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : 77.209;
    const precision = req.query.precision !== undefined ? Number(req.query.precision) : 4;
    const radiusKm = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : 30;

    const result = findNearbyDriversByGeohash({ lat, lng, precision, radiusKm });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// 8. Real Production Infrastructure Artifacts Reader (Allowlisted only)
router.get('/artifacts', (req, res) => {
  const artifacts = [];
  for (const [key, meta] of Object.entries(ARTIFACT_ALLOWLIST)) {
    const fullPath = path.resolve(repoRoot, meta.relPath);
    if (!fullPath.startsWith(repoRoot + path.sep)) continue;
    let content = '';
    try {
      content = fs.readFileSync(fullPath, 'utf8');
    } catch {
      content = `# File pending: ${meta.relPath}`;
    }
    artifacts.push({
      id: key,
      title: meta.title,
      category: meta.category,
      filePath: meta.relPath,
      language: meta.language,
      content,
    });
  }
  res.json({ artifacts });
});

export default router;
