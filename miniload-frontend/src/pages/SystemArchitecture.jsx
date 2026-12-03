import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Code2,
  Database,
  RefreshCw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import {
  createSystemSocket,
  fetchSystemOverview,
} from '../services/systemService';
import HldLldDiagram from '../components/architecture/HldLldDiagram';
import DataAndGeoLab from '../components/architecture/DataAndGeoLab';
import ResilienceAndRealtimeLab from '../components/architecture/ResilienceAndRealtimeLab';
import GraphQLAndDevOpsLab from '../components/architecture/GraphQLAndDevOpsLab';

const SECTIONS = [
  { id: 'hld', label: 'HLD, LLD & Load Balancer', icon: Server },
  { id: 'realtime', label: 'Socket.IO, Rate Limit & Faults', icon: ShieldAlert },
  { id: 'data', label: 'DB N+1, Mongo & Geohash', icon: Database },
  { id: 'graphql', label: 'GraphQL Playground', icon: Code2 },
  { id: 'devops', label: 'Docker, K8s & Jenkins CI/CD', icon: Box },
];

export default function SystemArchitecture() {
  const [activeSection, setActiveSection] = useState('hld');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Live Socket.IO /system namespace state
  const socketRef = useRef(null);
  const [socketState, setSocketState] = useState({
    connected: false,
    socketId: null,
    transport: 'connecting',
    lastRttMs: null,
    lastBroadcastAck: '',
    serverStats: null,
    events: [],
  });

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchSystemOverview();
      setOverview(data);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load system telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const sock = createSystemSocket();
    socketRef.current = sock;

    sock.on('connect', () => {
      setSocketState((prev) => ({
        ...prev,
        connected: true,
        socketId: sock.id,
        transport: sock.io?.engine?.transport?.name || 'polling',
      }));
    });

    sock.on('disconnect', () => {
      setSocketState((prev) => ({ ...prev, connected: false }));
    });

    sock.on('system:init', (payload) => {
      setSocketState((prev) => ({
        ...prev,
        socketId: payload.socketId || prev.socketId,
        transport: payload.transport || prev.transport,
        serverStats: payload.stats || prev.serverStats,
      }));
    });

    sock.on('system:transport-upgraded', (payload) => {
      setSocketState((prev) => ({
        ...prev,
        transport: payload.transport || prev.transport,
      }));
    });

    sock.on('system:event', (evt) => {
      setSocketState((prev) => ({
        ...prev,
        events: [evt, ...prev.events].slice(0, 25),
      }));
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, []);

  const handleSocketPing = () => {
    const sock = socketRef.current;
    if (!sock || !sock.connected) return;
    const sentAt = Date.now();
    sock.emit('system:ping', { sentAt }, (ack) => {
      const rtt = Math.max(1, Date.now() - sentAt);
      setSocketState((prev) => ({
        ...prev,
        lastRttMs: rtt,
        transport: ack?.transport || prev.transport,
        serverStats: ack?.stats || prev.serverStats,
      }));
    });
  };

  const handleSocketBroadcast = (eventId, label) => {
    const sock = socketRef.current;
    if (!sock || !sock.connected) return;
    sock.emit('system:broadcast-probe', { eventId, label }, (ack) => {
      if (!ack) return;
      const summary = ack.deduplicated
        ? `Duplicate event ${ack.eventId} safely dropped (idempotent guard active)`
        : `Event ${eventId} broadcast to ${ack.deliveredTo} client(s)`;
      setSocketState((prev) => ({ ...prev, lastBroadcastAck: summary }));
    });
  };

  return (
    <div className="min-h-screen bg-surface text-brand-black">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/10">
          <div>
            <div className="text-xs font-medium text-muted">
              MiniLoad Platform / System Design & Infrastructure Console
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-black mt-1">
              System Architecture Workbench
            </h1>
            <p className="text-sm text-muted mt-1 max-w-2xl">
              Live production implementations of HLD/LLD load balancing, Socket.IO telemetry, GraphQL, rate limiting, circuit breakers, N+1 DB optimization, MongoDB pipelines, Geohash dispatch, Docker, Kubernetes, and Jenkins CI/CD.
            </p>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-black/15 bg-white text-xs font-semibold text-brand-black hover:bg-surface-alt transition-colors whitespace-nowrap self-start md:self-auto shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh Runtime Metrics
          </button>
        </div>

        {/* Live Runtime Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 py-5 border-b border-black/10 text-xs font-mono tabular-nums">
          <div>
            <div className="text-muted font-sans">Runtime Uptime</div>
            <div className="text-base font-bold text-brand-black mt-0.5">
              {overview ? `${overview.uptimeSec}s` : '—'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Node Heap Used</div>
            <div className="text-base font-bold text-brand-black mt-0.5">
              {overview ? `${overview.memoryMb.heapUsed} / ${overview.memoryMb.heapTotal} MB` : '—'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Healthy LB Pods</div>
            <div className="text-base font-bold text-success mt-0.5">
              {overview ? `${overview.loadBalancer.healthyCount}/${overview.loadBalancer.totalNodes} pods` : '—'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Socket.IO Channel</div>
            <div className="text-base font-bold text-brand-black mt-0.5">
              {socketState.connected ? `${socketState.transport}` : 'connecting'}
            </div>
          </div>
          <div>
            <div className="text-muted font-sans">Circuit Breakers</div>
            <div className="text-base font-bold text-brand-black mt-0.5">
              {overview ? overview.resilience.sandboxBreaker.state : '—'}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg border border-danger/30 bg-danger/5 text-xs text-danger">
            {error}
          </div>
        )}

        {/* Workspace Canvas: Sidebar (256px) + Main Viewport */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[256px_minmax(0,1fr)] gap-6 items-start">
          {/* Sidebar Navigation */}
          <aside className="lg:sticky lg:top-20">
            <nav aria-label="Architecture modules" className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
              {SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-left text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-brand-yellow text-brand-black'
                        : 'bg-white border border-black/10 text-muted hover:text-brand-black hover:bg-surface-alt'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Content Viewport */}
          <main className="min-w-0">
            {loading && !overview ? (
              <div className="bg-white border border-black/10 rounded-xl p-8 text-sm text-muted">
                Loading live MiniLoad architecture telemetry...
              </div>
            ) : (
              <>
                {activeSection === 'hld' && (
                  <HldLldDiagram
                    loadBalancer={overview?.loadBalancer}
                    onRefresh={loadOverview}
                  />
                )}
                {activeSection === 'realtime' && (
                  <ResilienceAndRealtimeLab
                    socketState={socketState}
                    onSocketPing={handleSocketPing}
                    onSocketBroadcast={handleSocketBroadcast}
                    rateLimiting={overview?.rateLimiting}
                    resilience={overview?.resilience}
                    onRefresh={loadOverview}
                  />
                )}
                {activeSection === 'data' && (
                  <DataAndGeoLab dbSnapshot={overview?.database} />
                )}
                {activeSection === 'graphql' && (
                  <GraphQLAndDevOpsLab activeTab="graphql" />
                )}
                {activeSection === 'devops' && (
                  <GraphQLAndDevOpsLab activeTab="devops" />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
