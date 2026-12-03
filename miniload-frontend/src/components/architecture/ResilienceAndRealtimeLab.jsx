import React, { useState } from 'react';
import {
  Gauge,
  Radio,
  RotateCcw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import {
  probeRateLimiter,
  resetRateLimiterProbe,
  triggerCircuitBreaker,
} from '../../services/systemService';

export default function ResilienceAndRealtimeLab({
  socketState,
  onSocketPing,
  onSocketBroadcast,
  rateLimiting,
  resilience,
  onRefresh,
}) {
  // Rate Limit & Throttling Probe state
  const [probeHistory, setProbeHistory] = useState([]);
  const [probeBusy, setProbeBusy] = useState(false);

  // Circuit Breaker state
  const [cbSnapshot, setCbSnapshot] = useState(resilience?.sandboxBreaker || null);
  const [cbLastResult, setCbLastResult] = useState(null);
  const [cbBusy, setCbBusy] = useState(false);

  // Socket broadcast input
  const [broadcastText, setBroadcastText] = useState('Driver DRV-DEL-01 arrived within 250m of Connaught Place pickup');
  const [lastEventId, setLastEventId] = useState('');

  const activeCb = cbSnapshot || resilience?.sandboxBreaker;

  const handleSendRateProbe = async () => {
    setProbeBusy(true);
    const start = performance.now();
    try {
      const res = await probeRateLimiter();
      const elapsedMs = Math.round(performance.now() - start);
      setProbeHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          httpStatus: res.httpStatus,
          elapsedMs,
          remaining: res.headers.remaining ?? '0',
          throttleDelayMs: res.headers.throttleDelayMs ?? '0',
          retryAfter: res.headers.retryAfter || null,
          algorithm: res.headers.algorithm || 'token-bucket',
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 9),
      ]);
      onRefresh?.();
    } finally {
      setProbeBusy(false);
    }
  };

  const handleBurstProbes = async () => {
    setProbeBusy(true);
    try {
      for (let i = 0; i < 6; i += 1) {
        const start = performance.now();
        const res = await probeRateLimiter();
        const elapsedMs = Math.round(performance.now() - start);
        setProbeHistory((prev) => [
          {
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            httpStatus: res.httpStatus,
            elapsedMs,
            remaining: res.headers.remaining ?? '0',
            throttleDelayMs: res.headers.throttleDelayMs ?? '0',
            retryAfter: res.headers.retryAfter || null,
            algorithm: res.headers.algorithm || 'token-bucket',
            time: new Date().toLocaleTimeString(),
          },
          ...prev.slice(0, 9),
        ]);
      }
      onRefresh?.();
    } finally {
      setProbeBusy(false);
    }
  };

  const handleResetBucket = async () => {
    setProbeBusy(true);
    try {
      await resetRateLimiterProbe();
      setProbeHistory([]);
      onRefresh?.();
    } finally {
      setProbeBusy(false);
    }
  };

  const handleCircuitAction = async (action) => {
    setCbBusy(true);
    try {
      const res = await triggerCircuitBreaker(action);
      setCbSnapshot(res.snapshot);
      setCbLastResult(res.result);
      onRefresh?.();
    } finally {
      setCbBusy(false);
    }
  };

  const handleEmitBroadcast = (reuseId = false) => {
    const eventId = reuseId && lastEventId ? lastEventId : `evt_${Date.now().toString(36)}`;
    setLastEventId(eventId);
    onSocketBroadcast?.(eventId, broadcastText);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Live Socket.IO WebSocket & Real-Time Communication Lab */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Radio className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              WebSockets & Real-Time Communication (Socket.IO)
            </h2>
            <p className="text-sm text-muted mt-1">
              Live connection to MiniLoad&apos;s <code className="font-mono text-xs">/system</code> namespace with Engine.IO transport upgrade, server-acknowledged RTT ping, and idempotent room broadcasting.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono shrink-0">
            <span
              className={`w-2 h-2 rounded-full ${socketState.connected ? 'bg-success' : 'bg-danger'}`}
              aria-hidden="true"
            />
            <span className="font-semibold text-brand-black">
              {socketState.connected ? 'Connected' : 'Reconnecting'}
            </span>
            <span className="text-muted">·</span>
            <span className="text-muted">Transport: {socketState.transport}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-black/8 text-xs font-mono tabular-nums">
          <div>
            <div className="text-muted font-sans">Socket ID</div>
            <div className="font-semibold text-brand-black mt-0.5 truncate">
              {socketState.socketId || '—'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Measured RTT Ping</div>
            <div className="font-semibold text-success mt-0.5">
              {socketState.lastRttMs !== null ? `${socketState.lastRttMs} ms` : 'Click Ping'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Active Socket Clients</div>
            <div className="font-semibold text-brand-black mt-0.5">
              {socketState.serverStats?.totalClients ?? 1} connected
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">WS / Polling Split</div>
            <div className="font-semibold text-brand-black mt-0.5">
              {socketState.serverStats?.transports?.websocket ?? 0} ws / {socketState.serverStats?.transports?.polling ?? 0} poll
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={broadcastText}
            onChange={(e) => setBroadcastText(e.target.value)}
            aria-label="Broadcast event message"
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-black/15 bg-surface focus:outline-none focus:border-brand-yellow"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSocketPing}
              className="px-3.5 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
            >
              Measure Ping RTT
            </button>
            <button
              type="button"
              onClick={() => handleEmitBroadcast(false)}
              className="px-3.5 py-2 rounded-lg border border-black/15 bg-surface text-brand-black text-xs font-semibold hover:bg-surface-alt transition-colors whitespace-nowrap"
            >
              Broadcast Event
            </button>
            {lastEventId && (
              <button
                type="button"
                onClick={() => handleEmitBroadcast(true)}
                className="px-3.5 py-2 rounded-lg border border-black/15 bg-surface text-muted hover:text-brand-black text-xs font-semibold hover:bg-surface-alt transition-colors whitespace-nowrap"
              >
                Test Idempotency Replay
              </button>
            )}
          </div>
        </div>

        {socketState.lastBroadcastAck && (
          <div className="text-xs font-mono text-muted">
            Last Ack: {socketState.lastBroadcastAck}
          </div>
        )}

        <div>
          <div className="text-xs font-semibold text-brand-black mb-2">
            Live Server Event Stream (Room: <span className="font-mono">system-monitor</span>)
          </div>
          <div className="border border-black/10 rounded-lg bg-surface divide-y divide-black/6 max-h-52 overflow-y-auto text-xs font-mono">
            {socketState.events.length === 0 ? (
              <div className="p-4 text-muted font-sans">
                Waiting for live events — trigger any Load Balancer, GraphQL, DB, or Socket action to see real-time broadcasts appear instantly.
              </div>
            ) : (
              socketState.events.map((evt, idx) => (
                <div key={`${evt.timestamp}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-3">
                  <div className="truncate">
                    <span className="font-semibold text-brand-black">[{evt.type}]</span>{' '}
                    <span className="text-muted">{evt.summary}</span>
                  </div>
                  <span className="text-muted shrink-0 tabular-nums">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Rate Limiting & API Throttling (Token Bucket + Sliding Window) */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Gauge className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              Rate Limiting & API Throttling (Token Bucket + Sliding Window)
            </h2>
            <p className="text-sm text-muted mt-1">
              Probe capacity is 5 tokens (refills 0.4 tokens/sec). Below 2 tokens, soft throttling delays responses by 220ms; at 0 tokens, HTTP 429 fires with <code className="font-mono text-xs">Retry-After</code>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={probeBusy}
              onClick={handleSendRateProbe}
              className="px-3.5 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
            >
              Send 1 Request
            </button>
            <button
              type="button"
              disabled={probeBusy}
              onClick={handleBurstProbes}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/15 bg-surface text-brand-black text-xs font-semibold hover:bg-surface-alt transition-colors whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              Trigger 6x Burst
            </button>
            <button
              type="button"
              disabled={probeBusy}
              onClick={handleResetBucket}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-black/15 text-xs font-semibold text-muted hover:text-brand-black transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Refill
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-black/8 text-xs font-mono tabular-nums">
          <div>
            <div className="text-muted font-sans">Total API Requests</div>
            <div className="font-semibold text-brand-black mt-0.5">{rateLimiting?.totalRequests ?? 0}</div>
          </div>
          <div>
            <div className="text-muted font-sans">Allowed (200)</div>
            <div className="font-semibold text-success mt-0.5">{rateLimiting?.allowedRequests ?? 0}</div>
          </div>
          <div>
            <div className="text-muted font-sans">Soft Throttled</div>
            <div className="font-semibold text-amber-600 mt-0.5">{rateLimiting?.throttledRequests ?? 0}</div>
          </div>
          <div>
            <div className="text-muted font-sans">Blocked (HTTP 429)</div>
            <div className="font-semibold text-danger mt-0.5">{rateLimiting?.blockedRequests ?? 0}</div>
          </div>
        </div>

        {probeHistory.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-black/10 text-muted font-sans">
                  <th className="py-2 pr-4 font-semibold">Time</th>
                  <th className="py-2 pr-4 font-semibold">HTTP Status</th>
                  <th className="py-2 pr-4 font-semibold">Tokens Left</th>
                  <th className="py-2 pr-4 font-semibold">Throttle Delay</th>
                  <th className="py-2 text-right font-semibold">Client Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {probeHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-4 text-muted">{item.time}</td>
                    <td
                      className={`py-2 pr-4 font-semibold ${
                        item.httpStatus === 429
                          ? 'text-danger'
                          : Number(item.throttleDelayMs) > 0
                          ? 'text-amber-600'
                          : 'text-success'
                      }`}
                    >
                      {item.httpStatus === 429
                        ? `429 Blocked (Retry-After: ${item.retryAfter}s)`
                        : Number(item.throttleDelayMs) > 0
                        ? '200 Soft Throttled'
                        : '200 Allowed'}
                    </td>
                    <td className="py-2 pr-4 text-brand-black">{item.remaining} / 5</td>
                    <td className="py-2 pr-4 text-muted">{item.throttleDelayMs} ms</td>
                    <td className="py-2 text-right text-brand-black">{item.elapsedMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-muted">
            Click &ldquo;Trigger 6x Burst&rdquo; to watch the live Token Bucket allow the first 3 requests, soft-throttle requests 4–5 with a 220ms delay, and reject request 6 with HTTP 429.
          </p>
        )}
      </section>

      {/* Section 3: Fault Tolerance — Circuit Breaker, Exponential Backoff Retry & Bulkhead */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              Fault Tolerance: Circuit Breaker, Retry & Bulkhead
            </h2>
            <p className="text-sm text-muted mt-1">
              Trigger 3 upstream failures to trip the Circuit Breaker from <strong className="font-mono text-xs">CLOSED</strong> to <strong className="font-mono text-xs">OPEN</strong> (fail-fast cache fallback), then wait 8s for automatic <strong className="font-mono text-xs">HALF_OPEN</strong> recovery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={cbBusy}
              onClick={() => handleCircuitAction('succeed')}
              className="px-3.5 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
            >
              Send Healthy Call
            </button>
            <button
              type="button"
              disabled={cbBusy}
              onClick={() => handleCircuitAction('fail')}
              className="px-3.5 py-2 rounded-lg border border-danger/40 text-danger text-xs font-semibold hover:bg-danger/10 transition-colors whitespace-nowrap"
            >
              Inject Upstream Failure
            </button>
            <button
              type="button"
              disabled={cbBusy}
              onClick={() => handleCircuitAction('reset')}
              className="px-3 py-2 rounded-lg border border-black/15 text-xs font-semibold text-muted hover:text-brand-black transition-colors whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-3 border-y border-black/8 text-xs font-mono tabular-nums">
          <div>
            <div className="text-muted font-sans">Circuit State</div>
            <div
              className={`font-bold mt-0.5 ${
                activeCb?.state === 'OPEN'
                  ? 'text-danger'
                  : activeCb?.state === 'HALF_OPEN'
                  ? 'text-amber-600'
                  : 'text-success'
              }`}
            >
              {activeCb?.state || 'CLOSED'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Consecutive Failures</div>
            <div className="font-semibold text-brand-black mt-0.5">
              {activeCb?.failureCount ?? 0} / {activeCb?.failureThreshold ?? 3}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Fail-Fast Rejections</div>
            <div className="font-semibold text-brand-black mt-0.5">{activeCb?.totalRejected ?? 0}</div>
          </div>
          <div>
            <div className="text-muted font-sans">Cooldown Left</div>
            <div className="font-semibold text-brand-black mt-0.5">
              {Math.ceil((activeCb?.cooldownRemainingMs ?? 0) / 1000)}s
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Routing Bulkhead</div>
            <div className="font-semibold text-brand-black mt-0.5">
              {resilience?.routingBulkhead?.active ?? 0}/{resilience?.routingBulkhead?.maxConcurrent ?? 8} active
            </div>
          </div>
        </div>

        {cbLastResult && (
          <div className="p-3.5 rounded-lg bg-surface border border-black/10 text-xs font-mono space-y-1">
            <div className="font-semibold text-brand-black">
              Response Mode: {cbLastResult.usedFallback ? 'Graceful Fallback (Degraded Cache)' : 'Primary Upstream Succeeded'}
            </div>
            <div className="text-muted">{JSON.stringify(cbLastResult.data)}</div>
          </div>
        )}

        {(activeCb?.history || []).length > 0 && (
          <div className="text-xs space-y-1.5">
            <div className="font-semibold text-brand-black">State Transition Audit Log</div>
            <div className="divide-y divide-black/6 border border-black/10 rounded-lg bg-surface font-mono">
              {activeCb.history.map((h, i) => (
                <div key={`${h.at}-${i}`} className="px-3 py-2 flex items-center justify-between gap-3">
                  <span>
                    <strong>{h.from}</strong> -&gt; <strong>{h.to}</strong> · <span className="text-muted">{h.reason}</span>
                  </span>
                  <span className="text-muted shrink-0 tabular-nums">{new Date(h.at).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
