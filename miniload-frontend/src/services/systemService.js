import { apiFetch } from '../utils/errorMessages';
import { io } from 'socket.io-client';
import { getApiUrl, getSocketUrl } from './config';
import { getAccessToken } from './sessionStore';

const SYSTEM_API = getApiUrl('system');
const GRAPHQL_API = getApiUrl('graphql');

const authHeaders = () => {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const jsonRequest = async (url, options = {}) => {
  const res = await apiFetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
};

export const fetchSystemOverview = () => jsonRequest(`${SYSTEM_API}/overview`);

export const dispatchLoadBalancerRequest = (payload) =>
  jsonRequest(`${SYSTEM_API}/load-balancer/dispatch`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateLoadBalancerConfig = (payload) =>
  jsonRequest(`${SYSTEM_API}/load-balancer/config`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const probeRateLimiter = async () => {
  const res = await apiFetch(`${SYSTEM_API}/ratelimit/probe`, {
    method: 'POST',
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  return {
    httpStatus: res.status,
    headers: {
      algorithm: res.headers.get('x-ratelimit-algorithm'),
      limit: res.headers.get('x-ratelimit-limit'),
      remaining: res.headers.get('x-ratelimit-remaining') ?? '0',
      refillRate: res.headers.get('x-ratelimit-refill-rate'),
      throttleDelayMs: res.headers.get('x-throttle-delay-ms') || '0',
      retryAfter: res.headers.get('retry-after'),
    },
    data,
  };
};

export const resetRateLimiterProbe = () =>
  jsonRequest(`${SYSTEM_API}/ratelimit/reset`, { method: 'POST' });

export const triggerCircuitBreaker = (action) =>
  jsonRequest(`${SYSTEM_API}/resilience/circuit-breaker`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });

export const runNPlusOneDemo = (sampleSize = 12) =>
  jsonRequest(`${SYSTEM_API}/db/n-plus-one-demo`, {
    method: 'POST',
    body: JSON.stringify({ sampleSize }),
  });

export const runMongoPipelineDemo = ({ preset, statusFilter, useIndex }) =>
  jsonRequest(`${SYSTEM_API}/mongo/pipeline`, {
    method: 'POST',
    body: JSON.stringify({ preset, statusFilter, useIndex }),
  });

export const queryGeohashNearby = ({ lat, lng, precision = 4, radiusKm = 30 }) => {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    precision: String(precision),
    radiusKm: String(radiusKm),
  });
  return jsonRequest(`${SYSTEM_API}/geo/nearby?${params.toString()}`);
};

export const fetchInfraArtifacts = async () => {
  const data = await jsonRequest(`${SYSTEM_API}/artifacts`);
  return data.artifacts || [];
};

export const executeGraphQL = async ({ query, variables = {}, operationName }) => {
  const res = await apiFetch(GRAPHQL_API, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ query, variables, operationName }),
  });
  const payload = await res.json().catch(() => ({}));
  return { status: res.status, payload };
};

export const fetchGraphQLSdl = async () => {
  const res = await apiFetch(`${GRAPHQL_API}/sdl`, { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to load GraphQL SDL');
  return res.text();
};

export const createSystemSocket = () => {
  const baseUrl = getSocketUrl();
  return io(`${baseUrl}/system`, {
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1000,
    withCredentials: true,
  });
};
