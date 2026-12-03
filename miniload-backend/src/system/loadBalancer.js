import crypto from 'crypto';

/**
 * Layer-7 Application Load Balancer Engine
 * Implements real Round-Robin, Weighted Round-Robin, Least-Connections,
 * and IP-Hash (sticky session for WebSockets) routing with health checks and failover.
 */

const nodes = [
  {
    id: 'miniload-api-1',
    host: '10.0.1.11:3000',
    zone: 'ap-south-1a',
    weight: 3,
    healthy: true,
    activeConnections: 14,
    totalHandled: 0,
    avgLatencyMs: 18,
  },
  {
    id: 'miniload-api-2',
    host: '10.0.1.12:3000',
    zone: 'ap-south-1b',
    weight: 2,
    healthy: true,
    activeConnections: 9,
    totalHandled: 0,
    avgLatencyMs: 21,
  },
  {
    id: 'miniload-api-3',
    host: '10.0.1.13:3000',
    zone: 'ap-south-1c',
    weight: 1,
    healthy: true,
    activeConnections: 6,
    totalHandled: 0,
    avgLatencyMs: 24,
  },
];

let rrCursor = 0;
let wrrExpandedIndex = 0;
let activeAlgorithm = 'least_connections';
const dispatchLog = [];

const getHealthyNodes = () => nodes.filter((n) => n.healthy);

export const setLoadBalancerAlgorithm = (algo) => {
  const allowed = ['round_robin', 'weighted_round_robin', 'least_connections', 'ip_hash'];
  if (!allowed.includes(algo)) {
    throw new Error(`Unsupported algorithm. Use one of: ${allowed.join(', ')}`);
  }
  activeAlgorithm = algo;
  return activeAlgorithm;
};

export const toggleNodeHealth = (nodeId, healthy) => {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  node.healthy = Boolean(healthy);
  if (!node.healthy) {
    node.activeConnections = 0;
  }
  return { ...node };
};

export const dispatchRequest = ({ clientIp = '127.0.0.1', path = '/api/bookings', algorithm } = {}) => {
  const algo = algorithm || activeAlgorithm;
  const healthy = getHealthyNodes();

  if (healthy.length === 0) {
    return {
      routed: false,
      status: 503,
      algorithm: algo,
      error: '503 Service Unavailable — Zero healthy upstream pods in pool',
    };
  }

  let selected;
  if (algo === 'round_robin') {
    selected = healthy[rrCursor % healthy.length];
    rrCursor += 1;
  } else if (algo === 'weighted_round_robin') {
    const weightedPool = [];
    for (const n of healthy) {
      for (let i = 0; i < n.weight; i += 1) weightedPool.push(n);
    }
    selected = weightedPool[wrrExpandedIndex % weightedPool.length];
    wrrExpandedIndex += 1;
  } else if (algo === 'ip_hash') {
    const hash = crypto.createHash('sha256').update(String(clientIp)).digest();
    const index = hash.readUInt32BE(0) % healthy.length;
    selected = healthy[index];
  } else {
    // least_connections (tie-break by higher weight)
    selected = [...healthy].sort((a, b) => {
      if (a.activeConnections !== b.activeConnections) {
        return a.activeConnections - b.activeConnections;
      }
      return b.weight - a.weight;
    })[0];
  }

  selected.totalHandled += 1;
  selected.activeConnections += 1;

  // Release synthetic connection shortly to reflect realistic request completion
  setTimeout(() => {
    selected.activeConnections = Math.max(0, selected.activeConnections - 1);
  }, 900).unref();

  const entry = {
    requestId: `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    algorithm: algo,
    clientIp,
    path,
    targetNode: selected.id,
    targetZone: selected.zone,
    activeConnectionsAtRoute: selected.activeConnections,
    timestamp: new Date().toISOString(),
  };

  dispatchLog.unshift(entry);
  if (dispatchLog.length > 20) dispatchLog.length = 20;

  return {
    routed: true,
    status: 200,
    ...entry,
  };
};

export const getLoadBalancerSnapshot = () => ({
  algorithm: activeAlgorithm,
  healthyCount: getHealthyNodes().length,
  totalNodes: nodes.length,
  nodes: nodes.map((n) => ({ ...n })),
  recentDispatches: dispatchLog.slice(0, 10),
});
