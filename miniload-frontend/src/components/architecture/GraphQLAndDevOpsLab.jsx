import React, { useEffect, useState } from 'react';
import {
  Box,
  Check,
  Code2,
  Copy,
  GitMerge,
  Play,
  Terminal,
} from 'lucide-react';
import {
  executeGraphQL,
  fetchGraphQLSdl,
  fetchInfraArtifacts,
} from '../../services/systemService';

const GRAPHQL_PRESETS = [
  {
    id: 'fare_estimate',
    label: 'Fare Estimate (Delhi -> Noida)',
    query: `query EstimateDelhiToNoida {
  estimateFare(
    pickupLat: 28.6315
    pickupLng: 77.2167
    dropLat: 28.6279
    dropLng: 77.3649
    weight: 420
    isFragile: true
    stopCount: 1
  ) {
    distanceKm
    recommendedVehicle
    options {
      name
      maxWeight
      estimatedFare
    }
  }
}`,
  },
  {
    id: 'nearby_drivers',
    label: 'Geohash Nearby Drivers',
    query: `query NearbyMumbaiDrivers {
  nearbyDrivers(lat: 19.1136, lng: 72.8697, precision: 4, radiusKm: 35) {
    centerGeohash
    cellResolution
    candidatesEvaluated
    lookupDurationMs
    matches {
      id
      callsign
      geohash
      distanceKm
    }
  }
}`,
  },
  {
    id: 'system_health',
    label: 'System Health & LB Nodes',
    query: `query LiveSystemHealth {
  systemHealth {
    status
    uptimeSec
    loadBalancerAlgorithm
    healthyNodes
    totalNodes
    geocodingCircuitState
    nodes {
      id
      zone
      healthy
      totalHandled
    }
  }
}`,
  },
  {
    id: 'my_bookings',
    label: 'My Bookings (Auth + DataLoader)',
    query: `query MyBatchedBookings {
  myBookings(limit: 5) {
    id
    vehicleType
    status
    estimatedFare
    customer { name role }
    driver { name role }
  }
}`,
  },
];

const DOCKER_SINGLE_WORD_MAP = [
  { concept: 'Dockerfile', singleWord: 'Blueprint', detail: 'Declarative multi-stage build instructions (Vite builder + Node 22 Alpine runtime)' },
  { concept: 'Image', singleWord: 'Snapshot', detail: 'Immutable, layered read-only artifact pushed to GHCR and scanned by Trivy' },
  { concept: 'Container', singleWord: 'Runtime', detail: 'Isolated non-root process executing an Image with memory/CPU cgroup limits' },
  { concept: 'Docker Networking', singleWord: 'Isolation', detail: 'frontend-net (public NGINX LB) separated from internal backend-net (DB/Redis)' },
];

const JENKINS_STAGES = [
  { step: '01', name: 'Checkout & Install', detail: 'Deterministic npm ci from lockfile' },
  { step: '02', name: 'Parallel Quality Gates', detail: 'ESLint + npm audit + Node syntax check' },
  { step: '03', name: 'Build PWA Bundle', detail: 'Vite production bundle + Service Worker' },
  { step: '04', name: 'Docker & Trivy Scan', detail: 'Multi-stage build + CVE vulnerability scan' },
  { step: '05', name: 'Push to GHCR', detail: 'Immutable commit-SHA tag push on main' },
  { step: '06', name: 'K8s Rolling Deploy', detail: 'maxUnavailable: 0 + readiness probes' },
  { step: '07', name: 'Smoke & Auto-Rollback', detail: 'Health + GraphQL probe, auto undo on fail' },
];

export default function GraphQLAndDevOpsLab({ activeTab = 'graphql' }) {
  // GraphQL Playground state
  const [queryText, setQueryText] = useState(GRAPHQL_PRESETS[0].query);
  const [gqlResponse, setGqlResponse] = useState(null);
  const [gqlLoading, setGqlLoading] = useState(false);
  const [showSdl, setShowSdl] = useState(false);
  const [sdlText, setSdlText] = useState('');

  // DevOps Artifacts state
  const [artifacts, setArtifacts] = useState([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState('dockerfile');
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    fetchInfraArtifacts()
      .then((list) => {
        setArtifacts(list);
        if (list.length > 0) setSelectedArtifactId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const handleRunGraphQL = async () => {
    setGqlLoading(true);
    try {
      const res = await executeGraphQL({ query: queryText });
      setGqlResponse(res);
    } finally {
      setGqlLoading(false);
    }
  };

  const handleToggleSdl = async () => {
    if (!showSdl && !sdlText) {
      try {
        const text = await fetchGraphQLSdl();
        setSdlText(text);
      } catch {
        setSdlText('# Unable to load SDL');
      }
    }
    setShowSdl((v) => !v);
  };

  const handleCopyArtifact = async (artifact) => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopiedId(artifact.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const selectedArtifact = artifacts.find((a) => a.id === selectedArtifactId) || artifacts[0];

  return (
    <div className="space-y-8">
      {/* GraphQL Interactive Playground */}
      {(activeTab === 'graphql' || activeTab === 'all') && (
        <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
                <Code2 className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
                Live GraphQL API Playground (<code className="font-mono text-base">/api/graphql</code>)
              </h2>
              <p className="text-sm text-muted mt-1">
                Real GraphQL runtime with depth limiting (max 5), DataLoader-batched relations, and zero over-fetching.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleSdl}
                className="px-3 py-2 rounded-lg border border-black/15 bg-surface text-xs font-semibold text-brand-black hover:bg-surface-alt transition-colors whitespace-nowrap"
              >
                {showSdl ? 'Hide Schema SDL' : 'Inspect Schema SDL'}
              </button>
              <button
                type="button"
                disabled={gqlLoading}
                onClick={handleRunGraphQL}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {gqlLoading ? 'Executing...' : 'Execute Query'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {GRAPHQL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setQueryText(p.query)}
                className="px-3 py-1.5 rounded-lg border border-black/12 bg-surface text-xs font-semibold text-brand-black hover:bg-surface-alt transition-colors whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>

          {showSdl && (
            <pre className="p-4 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto max-h-64 text-brand-black">
              {sdlText}
            </pre>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label htmlFor="gql-editor" className="block text-xs font-semibold text-muted mb-1.5">
                GraphQL Query
              </label>
              <textarea
                id="gql-editor"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                rows={13}
                spellCheck={false}
                className="w-full p-3.5 rounded-lg border border-black/15 bg-surface font-mono text-xs text-brand-black focus:outline-none focus:border-brand-yellow"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-muted">JSON Response</span>
                {gqlResponse && (
                  <span className="font-mono tabular-nums text-muted">
                    HTTP {gqlResponse.status} · {gqlResponse.payload?.extensions?.executionTimeMs ?? 0} ms
                  </span>
                )}
              </div>
              <pre className="p-3.5 rounded-lg border border-black/10 bg-surface font-mono text-xs overflow-auto h-[272px] text-brand-black">
                {gqlResponse
                  ? JSON.stringify(gqlResponse.payload, null, 2)
                  : '// Click "Execute Query" to run against MiniLoad POST /api/graphql'}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* Docker Single-Word Map, Jenkins CI/CD Pipeline, and Kubernetes Configs */}
      {(activeTab === 'devops' || activeTab === 'all') && (
        <>
          {/* Docker Single-Word Mental Model */}
          <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
                <Box className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
                Docker Architecture in a Single Word
              </h2>
              <p className="text-sm text-muted mt-1">
                Distilled containerization model implemented in MiniLoad&apos;s multi-stage <code className="font-mono text-xs">Dockerfile</code> and isolated <code className="font-mono text-xs">docker-compose.yml</code> networks.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {DOCKER_SINGLE_WORD_MAP.map((item) => (
                <div key={item.concept} className="p-4 rounded-lg bg-surface border border-black/10 space-y-1.5">
                  <div className="text-xs font-semibold text-muted">{item.concept}</div>
                  <div className="font-display text-2xl font-bold text-brand-black">{item.singleWord}</div>
                  <p className="text-xs text-muted leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Jenkins CI/CD Pipeline Visual */}
          <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
                <GitMerge className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
                Jenkins CI/CD Pipeline & Kubernetes Auto-Rollback
              </h2>
              <p className="text-sm text-muted mt-1">
                7-stage automated delivery pipeline defined in <code className="font-mono text-xs">Jenkinsfile</code> targeting Kubernetes HPA + NGINX Ingress rate limiting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
              {JENKINS_STAGES.map((stage) => (
                <div key={stage.step} className="p-3 rounded-lg bg-surface border border-black/10 flex flex-col justify-between">
                  <div>
                    <div className="font-mono text-xs text-muted">{stage.step}</div>
                    <div className="text-xs font-bold text-brand-black mt-1">{stage.name}</div>
                  </div>
                  <div className="text-[11px] text-muted mt-2 leading-snug">{stage.detail}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Production Infrastructure File Viewer */}
          <section className="bg-white border border-black/10 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
                  Production Infrastructure & Kubernetes Manifests
                </h2>
                <p className="text-sm text-muted mt-1">
                  Live repository files ready for Docker, NGINX Load Balancing, Jenkins CI/CD, and Kubernetes clusters.
                </p>
              </div>
              {selectedArtifact && (
                <button
                  type="button"
                  onClick={() => handleCopyArtifact(selectedArtifact)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/15 bg-surface text-xs font-semibold text-brand-black hover:bg-surface-alt transition-colors whitespace-nowrap self-start"
                >
                  {copiedId === selectedArtifact.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy File
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {artifacts.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedArtifactId(art.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedArtifact?.id === art.id
                      ? 'bg-brand-yellow text-brand-black'
                      : 'bg-surface border border-black/10 text-muted hover:text-brand-black'
                  }`}
                >
                  {art.filePath}
                </button>
              ))}
            </div>

            {selectedArtifact && (
              <div className="space-y-2">
                <div className="text-xs text-muted font-mono">
                  {selectedArtifact.title} · {selectedArtifact.category} · {selectedArtifact.filePath}
                </div>
                <pre className="p-4 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed text-brand-black">
                  {selectedArtifact.content}
                </pre>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
