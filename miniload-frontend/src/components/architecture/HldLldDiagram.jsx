import React, { useState } from 'react';
import {
  Activity,
  Power,
  Send,
  Server,
} from 'lucide-react';
import {
  dispatchLoadBalancerRequest,
  updateLoadBalancerConfig,
} from '../../services/systemService';

const ALGORITHMS = [
  { id: 'least_connections', label: 'Least Connections', desc: 'Routes to pod with fewest active requests' },
  { id: 'round_robin', label: 'Round Robin', desc: 'Equal cyclic distribution across healthy pods' },
  { id: 'weighted_round_robin', label: 'Weighted RR', desc: 'Proportional to pod capacity (3:2:1)' },
  { id: 'ip_hash', label: 'IP Hash (Sticky)', desc: 'Consistent pod affinity for Socket.IO clients' },
];

const LLD_MODULES = [
  {
    layer: 'API Gateway & Edge',
    components: 'NGINX L7 LB, Sliding-Window Rate Limiter, Token Bucket Throttler, JWT + token_version Auth',
    contract: 'HTTP/1.1 + WS Upgrade -> X-RateLimit-* headers, 429 Retry-After',
  },
  {
    layer: 'Booking & Dispatch Core',
    components: 'BookingController, VehicleMatchingEngine, MultiStopDistanceCalc, HandoverOTPManager',
    contract: 'Transactional booking creation + ₹40/stop surcharge + state machine',
  },
  {
    layer: 'Real-Time Communication',
    components: 'Socket.IO Server (/ & /system namespaces), Redis Pub/Sub Adapter, Room Isolation',
    contract: 'Idempotent events, driver-location-update, 300m pickup arrival trigger',
  },
  {
    layer: 'Spatial & Location Engine',
    components: 'Base-32 Geohash Grid Index, 8-Neighbor Ring, Multi-Provider Geocoder + CircuitBreaker',
    contract: 'O(1) cell lookup, PIN code + Nominatim + Photon failover',
  },
  {
    layer: 'Persistence & Analytics',
    components: 'PostgreSQL Pooled Engine (DataLoader batching), MongoDB ESR/2dsphere/TTL Indexes',
    contract: 'Parameterized SQL, N+1 elimination, Aggregation Pipelines',
  },
];

const ARCHITECTURE_COMPARISON = [
  {
    dimension: 'Deployment Unit',
    monolith: 'Single Node.js + Vite bundle (current MiniLoad modular monolith)',
    microservices: 'Independent containers: Auth, Booking, Dispatch, Location, Payments',
  },
  {
    dimension: 'Scaling Granularity',
    monolith: 'Scale entire app horizontally via K8s HPA (2 to 12 pods)',
    microservices: 'Scale Location/Dispatch pods independently during peak rush hours',
  },
  {
    dimension: 'Database Boundary',
    monolith: 'Shared PostgreSQL schema with table-level composite indexes',
    microservices: 'Database-per-service (PostgreSQL ledger + MongoDB telemetry + Redis Geo)',
  },
  {
    dimension: 'Fault Isolation',
    monolith: 'In-process Circuit Breaker + Bulkhead isolates slow upstreams',
    microservices: 'Pod & service-mesh isolation; billing crash never drops live GPS tracking',
  },
  {
    dimension: 'Operational Complexity',
    monolith: 'Low latency in-process calls, single Jenkinsfile & Docker image',
    microservices: 'Requires API Gateway, distributed tracing, Saga/Outbox for transactions',
  },
];

export default function HldLldDiagram({ loadBalancer, onRefresh }) {
  const [viewMode, setViewMode] = useState('hld');
  const [archTopology, setArchTopology] = useState('microservices');
  const [lbState, setLbState] = useState(loadBalancer || null);
  const [clientIp, setClientIp] = useState('103.21.58.14');
  const [busy, setBusy] = useState(false);
  const [lastDispatch, setLastDispatch] = useState(null);

  const activeLb = lbState || loadBalancer;

  const handleAlgorithmChange = async (algorithm) => {
    setBusy(true);
    try {
      const res = await updateLoadBalancerConfig({ algorithm });
      setLbState(res.snapshot);
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNode = async (nodeId, currentHealthy) => {
    setBusy(true);
    try {
      const res = await updateLoadBalancerConfig({ nodeId, healthy: !currentHealthy });
      setLbState(res.snapshot);
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  };

  const handleDispatch = async (burstCount = 1) => {
    setBusy(true);
    try {
      const res = await dispatchLoadBalancerRequest({
        clientIp: clientIp.trim() || '103.21.58.14',
        path: '/api/bookings/estimate',
        burstCount,
      });
      setLbState(res.snapshot);
      setLastDispatch(res.dispatches[res.dispatches.length - 1]);
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Interactive HLD / LLD & Monolith vs Microservices Blueprint */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black">
              High-Level & Low-Level System Design
            </h2>
            <p className="text-sm text-muted mt-1">
              End-to-end MiniLoad request path from PWA clients through NGINX L7 Load Balancer, GraphQL/REST, Socket.IO, and sharded data stores.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-surface-alt rounded-lg self-start shrink-0">
            {[
              { id: 'hld', label: 'HLD Diagram' },
              { id: 'lld', label: 'LLD Modules' },
              { id: 'compare', label: 'Monolith vs Microservices' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === tab.id
                    ? 'bg-white text-brand-black shadow-sm'
                    : 'text-muted hover:text-brand-black'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {viewMode === 'hld' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
              <div className="flex items-center gap-2">
                <span>Topology Mode:</span>
                <button
                  type="button"
                  onClick={() => setArchTopology('monolith')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    archTopology === 'monolith'
                      ? 'bg-brand-yellow text-brand-black'
                      : 'bg-surface-alt text-muted hover:text-brand-black'
                  }`}
                >
                  Modular Monolith (Active)
                </button>
                <button
                  type="button"
                  onClick={() => setArchTopology('microservices')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    archTopology === 'microservices'
                      ? 'bg-brand-yellow text-brand-black'
                      : 'bg-surface-alt text-muted hover:text-brand-black'
                  }`}
                >
                  Target Microservices Scale
                </button>
              </div>
              <span className="font-mono tabular-nums">
                TLS 1.3 · L7 Load Balancer · Sticky WebSockets · Multi-AZ Replicas
              </span>
            </div>

            <div className="overflow-x-auto border border-black/10 rounded-lg bg-surface p-4">
              <svg
                viewBox="0 0 980 340"
                className="w-full min-w-[740px] h-auto"
                role="img"
                aria-label="MiniLoad High-Level System Architecture Diagram"
              >
                <defs>
                  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#6B6459" />
                  </marker>
                </defs>

                {/* Column 1: Clients */}
                <rect x="16" y="42" width="150" height="72" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="91" y="72" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Customer PWA</text>
                <text x="91" y="92" textAnchor="middle" fontSize="10" fill="#6B6459">Android / iOS / Web</text>

                <rect x="16" y="134" width="150" height="72" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="91" y="164" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Driver GPS App</text>
                <text x="91" y="184" textAnchor="middle" fontSize="10" fill="#6B6459">Socket.IO Live Telemetry</text>

                <rect x="16" y="226" width="150" height="72" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="91" y="256" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Admin & GraphQL</text>
                <text x="91" y="276" textAnchor="middle" fontSize="10" fill="#6B6459">Ops Console + Partners</text>

                {/* Arrows Client -> LB */}
                <line x1="166" y1="78" x2="220" y2="152" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="166" y1="170" x2="220" y2="170" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="166" y1="262" x2="220" y2="188" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />

                {/* Column 2: Edge LB + Rate Limiter */}
                <rect x="224" y="84" width="166" height="172" rx="10" fill="#FFC900" fillOpacity="0.14" stroke="#D9A700" strokeWidth="1.5" />
                <text x="307" y="114" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">NGINX L7 LB</text>
                <text x="307" y="134" textAnchor="middle" fontSize="10" fill="#6B6459">K8s Ingress Edge</text>
                <line x1="242" y1="148" x2="372" y2="148" stroke="#D9A700" strokeOpacity="0.4" />
                <text x="307" y="170" textAnchor="middle" fontSize="10" fill="currentColor">Least-Conn (REST/GQL)</text>
                <text x="307" y="190" textAnchor="middle" fontSize="10" fill="currentColor">IP-Hash (Socket.IO)</text>
                <text x="307" y="210" textAnchor="middle" fontSize="10" fill="currentColor">Token Bucket + 429</text>
                <text x="307" y="232" textAnchor="middle" fontSize="10" fill="#6B6459">TLS Termination</text>

                {/* Arrows LB -> Services */}
                <line x1="390" y1="130" x2="444" y2="90" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="390" y1="170" x2="444" y2="170" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="390" y1="210" x2="444" y2="250" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />

                {/* Column 3: Compute Layer (switches Monolith vs Microservices) */}
                {archTopology === 'monolith' ? (
                  <g>
                    <rect x="448" y="42" width="234" height="256" rx="10" fill="#FFFFFF" stroke="#15140F" strokeWidth="1.5" className="dark:fill-[#14161D] dark:stroke-[#E5E2DC]" />
                    <text x="565" y="72" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">MiniLoad API Pods (HPA 2–12)</text>
                    <text x="565" y="92" textAnchor="middle" fontSize="10" fill="#6B6459">Express 5 · GraphQL · Socket.IO</text>
                    <rect x="466" y="108" width="198" height="36" rx="6" fill="#F1EFE9" className="dark:fill-[#1E212B]" />
                    <text x="565" y="130" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">Auth, Bookings & Payments</text>
                    <rect x="466" y="154" width="198" height="36" rx="6" fill="#F1EFE9" className="dark:fill-[#1E212B]" />
                    <text x="565" y="176" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">Geohash Dispatch & Location</text>
                    <rect x="466" y="200" width="198" height="36" rx="6" fill="#F1EFE9" className="dark:fill-[#1E212B]" />
                    <text x="565" y="222" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">Circuit Breaker + DataLoader</text>
                    <text x="565" y="268" textAnchor="middle" fontSize="10" fill="#6B6459">Zero-downtime Rolling Deploy</text>
                  </g>
                ) : (
                  <g>
                    <rect x="448" y="28" width="234" height="64" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                    <text x="565" y="54" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Booking & Billing Service</text>
                    <text x="565" y="74" textAnchor="middle" fontSize="10" fill="#6B6459">GraphQL + REST · DataLoader</text>

                    <rect x="448" y="106" width="234" height="64" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                    <text x="565" y="132" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Location & Dispatch Service</text>
                    <text x="565" y="152" textAnchor="middle" fontSize="10" fill="#6B6459">Geohash Grid · Circuit Breaker</text>

                    <rect x="448" y="184" width="234" height="64" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                    <text x="565" y="210" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Real-Time Socket Gateway</text>
                    <text x="565" y="230" textAnchor="middle" fontSize="10" fill="#6B6459">Socket.IO Rooms · Redis Pub/Sub</text>

                    <rect x="448" y="262" width="234" height="52" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                    <text x="565" y="284" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Auth & Safety (SOS) Service</text>
                    <text x="565" y="302" textAnchor="middle" fontSize="10" fill="#6B6459">JWT Rotation · OTP · Alerts</text>
                  </g>
                )}

                {/* Arrows Compute -> Data Stores */}
                <line x1="682" y1="88" x2="742" y2="76" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="682" y1="170" x2="742" y2="170" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />
                <line x1="682" y1="248" x2="742" y2="262" stroke="#6B6459" strokeWidth="1.4" markerEnd="url(#arrow)" />

                {/* Column 4: Data & Cache Layer (backend-net isolated) */}
                <rect x="746" y="34" width="216" height="78" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="854" y="62" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">PostgreSQL (Pooled)</text>
                <text x="854" y="80" textAnchor="middle" fontSize="10" fill="#6B6459">ACID Bookings, Payouts, KYC</text>
                <text x="854" y="97" textAnchor="middle" fontSize="10" fill="#6B6459">Composite B-Tree Indexes</text>

                <rect x="746" y="130" width="216" height="78" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="854" y="158" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">MongoDB Analytics</text>
                <text x="854" y="176" textAnchor="middle" fontSize="10" fill="#6B6459">2dsphere Geo · TTL · ESR Index</text>
                <text x="854" y="193" textAnchor="middle" fontSize="10" fill="#6B6459">Aggregation Pipelines</text>

                <rect x="746" y="226" width="216" height="78" rx="8" fill="#FFFFFF" stroke="#D1CFC8" strokeWidth="1.2" className="dark:fill-[#14161D] dark:stroke-[#2E3342]" />
                <text x="854" y="254" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">Redis Cluster</text>
                <text x="854" y="272" textAnchor="middle" fontSize="10" fill="#6B6459">Socket.IO Adapter · Rate Limits</text>
                <text x="854" y="289" textAnchor="middle" fontSize="10" fill="#6B6459">Geohash Cache (backend-net)</text>
              </svg>
            </div>
          </div>
        )}

        {viewMode === 'lld' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 text-xs text-muted">
                  <th className="py-2.5 pr-4 font-semibold">Architectural Layer</th>
                  <th className="py-2.5 pr-4 font-semibold">Core Classes & Modules</th>
                  <th className="py-2.5 font-semibold">Interface & SLA Contract</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {LLD_MODULES.map((row) => (
                  <tr key={row.layer} className="hover:bg-black/[0.02]">
                    <td className="py-3 pr-4 font-semibold text-brand-black whitespace-nowrap">
                      {row.layer}
                    </td>
                    <td className="py-3 pr-4 text-muted">{row.components}</td>
                    <td className="py-3 font-mono text-xs text-brand-black">{row.contract}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'compare' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 text-xs text-muted">
                  <th className="py-2.5 pr-4 font-semibold">System Dimension</th>
                  <th className="py-2.5 pr-4 font-semibold">Modular Monolith (Stage 1)</th>
                  <th className="py-2.5 font-semibold">Microservices + LB (Hyper-Scale)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {ARCHITECTURE_COMPARISON.map((row) => (
                  <tr key={row.dimension} className="hover:bg-black/[0.02]">
                    <td className="py-3 pr-4 font-semibold text-brand-black whitespace-nowrap">
                      {row.dimension}
                    </td>
                    <td className="py-3 pr-4 text-muted">{row.monolith}</td>
                    <td className="py-3 text-brand-black">{row.microservices}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: Interactive Layer-7 Load Balancer & Node Failover Simulator */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Server className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              Live Layer-7 Load Balancer & Failover Pool
            </h2>
            <p className="text-sm text-muted mt-1">
              Switch routing algorithms, simulate pod failures, and dispatch real requests to observe live traffic balancing.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-muted">
            Healthy Pods: {activeLb?.healthyCount ?? 0}/{activeLb?.totalNodes ?? 3} · Active Algorithm:{' '}
            <span className="text-brand-black font-semibold">{activeLb?.algorithm || 'least_connections'}</span>
          </div>
        </div>

        {/* Algorithm selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ALGORITHMS.map((algo) => {
            const isSelected = activeLb?.algorithm === algo.id;
            return (
              <button
                key={algo.id}
                type="button"
                disabled={busy}
                onClick={() => handleAlgorithmChange(algo.id)}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  isSelected
                    ? 'border-brand-yellow bg-brand-yellow/12 text-brand-black'
                    : 'border-black/10 bg-surface hover:bg-surface-alt text-brand-black'
                }`}
              >
                <div className="text-sm font-semibold">{algo.label}</div>
                <div className="text-xs text-muted mt-1">{algo.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Upstream Pod Pool Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-black/10 text-xs text-muted">
                <th className="py-2.5 pr-4 font-semibold">Upstream Pod</th>
                <th className="py-2.5 pr-4 font-semibold">Availability Zone</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Weight</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Active Conns</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Total Routed</th>
                <th className="py-2.5 pr-4 font-semibold">Health Status</th>
                <th className="py-2.5 text-right font-semibold">Failover Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6">
              {(activeLb?.nodes || []).map((node) => (
                <tr key={node.id} className="hover:bg-black/[0.02]">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-brand-black">
                    {node.id} <span className="text-muted font-normal">({node.host})</span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-muted">{node.zone}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-right tabular-nums">{node.weight}x</td>
                  <td className="py-3 pr-4 font-mono text-xs text-right tabular-nums">{node.activeConnections}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-right tabular-nums font-semibold">
                    {node.totalHandled}
                  </td>
                  <td className="py-3 pr-4 text-xs font-semibold">
                    <span className={node.healthy ? 'text-success' : 'text-danger'}>
                      {node.healthy ? 'Healthy (200 OK)' : 'Drained (Unhealthy)'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleNode(node.id, node.healthy)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/15 text-xs font-semibold hover:bg-surface-alt transition-colors whitespace-nowrap"
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" />
                      {node.healthy ? 'Simulate Crash' : 'Restore Pod'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Dispatch Request Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-4 border-t border-black/10">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <label htmlFor="lb-client-ip" className="text-xs font-semibold text-muted whitespace-nowrap">
              Client IP:
            </label>
            <input
              id="lb-client-ip"
              type="text"
              value={clientIp}
              onChange={(e) => setClientIp(e.target.value)}
              placeholder="103.21.58.14"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-black/15 bg-surface focus:outline-none focus:border-brand-yellow"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDispatch(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Route 1 Request
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDispatch(6)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 bg-surface text-brand-black text-xs font-semibold hover:bg-surface-alt transition-colors whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              Send 6-Request Burst
            </button>
          </div>
        </div>

        {lastDispatch && (
          <div className="text-xs font-mono text-muted flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className={lastDispatch.routed ? 'text-success font-semibold' : 'text-danger font-semibold'}>
              {lastDispatch.routed ? `HTTP 200 -> ${lastDispatch.targetNode} (${lastDispatch.targetZone})` : lastDispatch.error}
            </span>
            {lastDispatch.routed && (
              <>
                <span>·</span>
                <span>Algorithm: {lastDispatch.algorithm}</span>
                <span>·</span>
                <span>Client IP: {lastDispatch.clientIp}</span>
                <span>·</span>
                <span>Request ID: {lastDispatch.requestId}</span>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
