import React, { useState } from 'react';
import { Database, Compass, Layers, Play } from 'lucide-react';
import {
  queryGeohashNearby,
  runMongoPipelineDemo,
  runNPlusOneDemo,
} from '../../services/systemService';

const CITY_HUBS = [
  { name: 'New Delhi (Connaught Place)', lat: 28.6315, lng: 77.2167 },
  { name: 'Mumbai (Andheri East)', lat: 19.1136, lng: 72.8697 },
  { name: 'Bengaluru (Koramangala)', lat: 12.9352, lng: 77.6245 },
  { name: 'Lucknow (Hazratganj)', lat: 26.8467, lng: 80.9462 },
  { name: 'Jaipur (Sitapura)', lat: 26.7863, lng: 75.8398 },
  { name: 'Patna (Boring Road)', lat: 25.6127, lng: 85.1185 },
];

export default function DataAndGeoLab({ dbSnapshot }) {
  // 1. N+1 Database Optimizer state
  const [sampleSize, setSampleSize] = useState(12);
  const [nPlusOneResult, setNPlusOneResult] = useState(null);
  const [nPlusOneLoading, setNPlusOneLoading] = useState(false);

  // 2. MongoDB Pipeline state
  const [mongoPreset, setMongoPreset] = useState('revenue_by_vehicle');
  const [mongoStatus, setMongoStatus] = useState('completed');
  const [mongoUseIndex, setMongoUseIndex] = useState(true);
  const [mongoReport, setMongoReport] = useState(null);
  const [mongoLoading, setMongoLoading] = useState(false);

  // 3. Geohash Spatial Index state
  const [selectedHubIdx, setSelectedHubIdx] = useState(0);
  const [geoPrecision, setGeoPrecision] = useState(4);
  const [geoResult, setGeoResult] = useState(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const handleRunNPlusOne = async () => {
    setNPlusOneLoading(true);
    try {
      const res = await runNPlusOneDemo(sampleSize);
      setNPlusOneResult(res.benchmark);
    } finally {
      setNPlusOneLoading(false);
    }
  };

  const handleRunMongoPipeline = async () => {
    setMongoLoading(true);
    try {
      const res = await runMongoPipelineDemo({
        preset: mongoPreset,
        statusFilter: mongoStatus,
        useIndex: mongoUseIndex,
      });
      setMongoReport(res);
    } finally {
      setMongoLoading(false);
    }
  };

  const handleRunGeohash = async () => {
    setGeoLoading(true);
    try {
      const hub = CITY_HUBS[selectedHubIdx];
      const res = await queryGeohashNearby({
        lat: hub.lat,
        lng: hub.lng,
        precision: geoPrecision,
        radiusKm: 35,
      });
      setGeoResult(res);
    } finally {
      setGeoLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Database Optimization, Connection Pooling & N+1 Problem */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Database className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              Database Pooling & N+1 Query Optimization
            </h2>
            <p className="text-sm text-muted mt-1">
              Live comparison of a naive sequential N+1 loop against DataLoader-batched <code className="font-mono text-xs">ANY($1)</code> / <code className="font-mono text-xs">LEFT JOIN</code> execution.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="n1-rows" className="text-xs font-semibold text-muted whitespace-nowrap">
              Bookings:
            </label>
            <select
              id="n1-rows"
              value={sampleSize}
              onChange={(e) => setSampleSize(Number(e.target.value))}
              className="px-2.5 py-2 text-xs font-mono rounded-lg border border-black/15 bg-surface"
            >
              <option value={8}>8 rows</option>
              <option value={12}>12 rows</option>
              <option value={20}>20 rows</option>
              <option value={30}>30 rows</option>
            </select>
            <button
              type="button"
              disabled={nPlusOneLoading}
              onClick={handleRunNPlusOne}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {nPlusOneLoading ? 'Benchmarking...' : 'Run N+1 Benchmark'}
            </button>
          </div>
        </div>

        {/* Pool Configuration Metadata Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-black/8 text-xs">
          <div>
            <div className="text-muted">Engine</div>
            <div className="font-semibold text-brand-black mt-0.5 truncate">
              {dbSnapshot?.engine || 'PostgreSQL Pool'}
            </div>
          </div>
          <div>
            <div className="text-muted">Pool Max / Idle</div>
            <div className="font-mono tabular-nums font-semibold text-brand-black mt-0.5">
              {dbSnapshot?.poolConfig?.maxConnections ?? 20} max · {dbSnapshot?.poolConfig?.idleTimeoutMillis ?? 30000}ms idle
            </div>
          </div>
          <div>
            <div className="text-muted">Statement Timeout</div>
            <div className="font-mono tabular-nums font-semibold text-brand-black mt-0.5">
              {dbSnapshot?.poolConfig?.statementTimeoutMs ?? 10000} ms
            </div>
          </div>
          <div>
            <div className="text-muted">Batched Queries Saved</div>
            <div className="font-mono tabular-nums font-semibold text-success mt-0.5">
              {dbSnapshot?.telemetry?.batchedQueriesSaved ?? 0} round-trips
            </div>
          </div>
        </div>

        {nPlusOneResult ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-surface border border-black/10">
                <div className="text-xs text-muted">Naive N+1 Loop</div>
                <div className="text-2xl font-mono tabular-nums font-bold text-danger mt-1">
                  {nPlusOneResult.naive.queryCount} SQL queries
                </div>
                <div className="text-xs font-mono tabular-nums text-muted mt-1">
                  Est. VPC latency: {nPlusOneResult.naive.estimatedVpcMs} ms
                </div>
              </div>
              <div className="p-4 rounded-lg bg-surface border border-black/10">
                <div className="text-xs text-muted">Optimized JOIN / DataLoader</div>
                <div className="text-2xl font-mono tabular-nums font-bold text-success mt-1">
                  {nPlusOneResult.optimized.queryCount} SQL queries
                </div>
                <div className="text-xs font-mono tabular-nums text-muted mt-1">
                  Est. VPC latency: {nPlusOneResult.optimized.estimatedVpcMs} ms
                </div>
              </div>
              <div className="p-4 rounded-lg bg-surface border border-black/10">
                <div className="text-xs text-muted">Measured Improvement</div>
                <div className="text-2xl font-mono tabular-nums font-bold text-brand-black mt-1">
                  {nPlusOneResult.impact.queriesReducedPct}% fewer queries
                </div>
                <div className="text-xs font-mono tabular-nums text-muted mt-1">
                  {nPlusOneResult.impact.speedupFactor}x faster ({nPlusOneResult.impact.queriesSaved} round-trips eliminated)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold text-danger mb-1.5">Naive N+1 SQL Trace (Anti-Pattern)</div>
                <pre className="p-3 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto text-brand-black">
                  {nPlusOneResult.naive.sqlSamples.join('\n')}
                </pre>
              </div>
              <div>
                <div className="text-xs font-semibold text-success mb-1.5">Optimized Batched / JOIN SQL Plan</div>
                <pre className="p-3 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto text-brand-black">
                  {nPlusOneResult.optimized.sqlSamples.join('\n')}
                </pre>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted">
            Click &ldquo;Run N+1 Benchmark&rdquo; to execute both query strategies against the MiniLoad database pool and compare round-trip counts.
          </p>
        )}

        {/* Active PostgreSQL Indexes */}
        <div className="overflow-x-auto">
          <div className="text-xs font-semibold text-brand-black mb-2">Active PostgreSQL Production Indexes</div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/10 text-muted">
                <th className="py-2 pr-4 font-semibold">Table</th>
                <th className="py-2 pr-4 font-semibold">Index Name</th>
                <th className="py-2 pr-4 font-semibold">Key Columns</th>
                <th className="py-2 font-semibold">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6 font-mono">
              {(dbSnapshot?.indexesActive || []).map((idx) => (
                <tr key={idx.name}>
                  <td className="py-2 pr-4 text-brand-black font-semibold">{idx.table}</td>
                  <td className="py-2 pr-4 text-muted">{idx.name}</td>
                  <td className="py-2 pr-4 text-brand-black">{idx.columns}</td>
                  <td className="py-2 text-muted font-sans">{idx.type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: MongoDB Indexing & Aggregation Pipeline */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Layers className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              MongoDB Indexing & Aggregation Pipeline
            </h2>
            <p className="text-sm text-muted mt-1">
              Execute live <code className="font-mono text-xs">$match -&gt; $group -&gt; $project -&gt; $sort</code> pipelines and compare <code className="font-mono text-xs">IXSCAN</code> vs <code className="font-mono text-xs">COLLSCAN</code> query plans.
            </p>
          </div>
          <button
            type="button"
            disabled={mongoLoading}
            onClick={handleRunMongoPipeline}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap self-start"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {mongoLoading ? 'Running Pipeline...' : 'Execute Pipeline'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="mongo-preset" className="font-semibold text-muted">Pipeline:</label>
            <select
              id="mongo-preset"
              value={mongoPreset}
              onChange={(e) => setMongoPreset(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-black/15 bg-surface font-medium"
            >
              <option value="revenue_by_vehicle">Revenue & Utilization by Vehicle</option>
              <option value="city_demand_summary">City Demand & Avg Cargo Weight</option>
              <option value="high_value_routes">High-Value Routes (&gt;= ₹400)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="mongo-status" className="font-semibold text-muted">$match status:</label>
            <select
              id="mongo-status"
              value={mongoStatus}
              onChange={(e) => setMongoStatus(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-black/15 bg-surface font-medium"
            >
              <option value="completed">completed</option>
              <option value="all">all statuses</option>
              <option value="picked_up">picked_up</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-brand-black">
            <input
              type="checkbox"
              checked={mongoUseIndex}
              onChange={(e) => setMongoUseIndex(e.target.checked)}
              className="rounded border-black/25 accent-brand-yellow"
            />
            Use Covered Compound Index (IXSCAN)
          </label>
        </div>

        {mongoReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs font-mono tabular-nums p-4 rounded-lg bg-surface border border-black/10">
              <div>
                <div className="text-muted font-sans">Winning Plan</div>
                <div className={`font-bold mt-1 ${mongoReport.explainPlan.coveredQuery ? 'text-success' : 'text-danger'}`}>
                  {mongoReport.explainPlan.winningPlan}
                </div>
              </div>
              <div>
                <div className="text-muted font-sans">Docs Examined</div>
                <div className="font-bold text-brand-black mt-1">
                  {mongoReport.explainPlan.docsExamined} / {mongoReport.corpusSize}
                </div>
              </div>
              <div>
                <div className="text-muted font-sans">Index Keys Examined</div>
                <div className="font-bold text-brand-black mt-1">{mongoReport.explainPlan.keysExamined}</div>
              </div>
              <div>
                <div className="text-muted font-sans">Execution Time</div>
                <div className="font-bold text-brand-black mt-1">{mongoReport.explainPlan.executionTimeMs} ms</div>
              </div>
              <div className="md:col-span-4 text-muted font-sans pt-2 border-t border-black/8">
                {mongoReport.explainPlan.projectedAtScaleNote}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold text-muted mb-1.5">Aggregation Pipeline Stages</div>
                <pre className="p-3 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto max-h-60">
                  {JSON.stringify(mongoReport.pipeline, null, 2)}
                </pre>
              </div>
              <div>
                <div className="text-xs font-semibold text-muted mb-1.5">Pipeline Output ({mongoReport.results.length} docs)</div>
                <pre className="p-3 rounded-lg bg-surface border border-black/10 text-xs font-mono overflow-x-auto max-h-60">
                  {JSON.stringify(mongoReport.results, null, 2)}
                </pre>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className="text-xs font-semibold text-brand-black mb-2">Production MongoDB Index Catalog (ESR · 2dsphere · TTL)</div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/10 text-muted">
                    <th className="py-2 pr-4 font-semibold">Collection</th>
                    <th className="py-2 pr-4 font-semibold">Index Key Spec</th>
                    <th className="py-2 pr-4 font-semibold">Pattern</th>
                    <th className="py-2 font-semibold">MiniLoad Use Case</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6">
                  {mongoReport.indexes.map((spec) => (
                    <tr key={spec.name}>
                      <td className="py-2 pr-4 font-mono font-semibold text-brand-black">{spec.collection}</td>
                      <td className="py-2 pr-4 font-mono text-muted">{JSON.stringify(spec.keys)}</td>
                      <td className="py-2 pr-4 text-brand-black">{spec.rule}</td>
                      <td className="py-2 text-muted">{spec.useCase}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Scalable Mapping Architecture — Geohash Spatial Index */}
      <section className="bg-white border border-black/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-brand-black flex items-center gap-2">
              <Compass className="w-5 h-5 text-brand-yellow shrink-0" aria-hidden="true" />
              Scalable Mapping Architecture (Geohash Spatial Grid)
            </h2>
            <p className="text-sm text-muted mt-1">
              Encodes Indian cities into Base-32 Geohash cells + 8 adjacent neighbor cells for O(1) nearby driver dispatch without scanning the whole fleet.
            </p>
          </div>
          <button
            type="button"
            disabled={geoLoading}
            onClick={handleRunGeohash}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-yellow text-brand-black text-xs font-bold hover:brightness-95 transition-all whitespace-nowrap self-start"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {geoLoading ? 'Scanning Cells...' : 'Query Nearby Drivers'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="geo-hub" className="font-semibold text-muted">Pickup Hub:</label>
            <select
              id="geo-hub"
              value={selectedHubIdx}
              onChange={(e) => setSelectedHubIdx(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg border border-black/15 bg-surface font-medium"
            >
              {CITY_HUBS.map((h, i) => (
                <option key={h.name} value={i}>{h.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="geo-prec" className="font-semibold text-muted">Geohash Precision:</label>
            <select
              id="geo-prec"
              value={geoPrecision}
              onChange={(e) => setGeoPrecision(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg border border-black/15 bg-surface font-mono"
            >
              <option value={4}>Precision 4 (~39km city cell)</option>
              <option value={5}>Precision 5 (~4.9km hyperlocal cell)</option>
            </select>
          </div>
        </div>

        {geoResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-muted border-y border-black/8 py-3">
              <span>Center Cell: <strong className="text-brand-black">{geoResult.centerGeohash}</strong></span>
              <span>·</span>
              <span>Resolution: {geoResult.cellResolution}</span>
              <span>·</span>
              <span>Candidates Checked: <strong className="text-brand-black">{geoResult.candidatesEvaluated}/{geoResult.totalFleetIndexed}</strong> ({geoResult.fullScanAvoidedPct}% fleet skipped)</span>
              <span>·</span>
              <span>Lookup: <strong className="text-success">{geoResult.lookupDurationMs} ms</strong></span>
            </div>

            <div className="text-xs font-mono text-muted">
              9-Cell Ring Scanned: <span className="text-brand-black">{geoResult.cellsScanned.join(' · ')}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/10 text-muted">
                    <th className="py-2 pr-4 font-semibold">Driver ID</th>
                    <th className="py-2 pr-4 font-semibold">Callsign</th>
                    <th className="py-2 pr-4 font-semibold">Geohash Cell</th>
                    <th className="py-2 pr-4 font-semibold">Vehicle</th>
                    <th className="py-2 text-right font-semibold">Road Distance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6">
                  {geoResult.matches.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-muted">
                        No drivers inside precision-{geoResult.query.precision} cells. Try Precision 4 for wider city coverage.
                      </td>
                    </tr>
                  ) : (
                    geoResult.matches.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-4 font-mono font-semibold text-brand-black">{m.id}</td>
                        <td className="py-2 pr-4 text-brand-black">{m.callsign}</td>
                        <td className="py-2 pr-4 font-mono text-muted">{m.geohash}</td>
                        <td className="py-2 pr-4 font-mono text-muted">{m.vehicleType}</td>
                        <td className="py-2 text-right font-mono tabular-nums font-semibold text-success">
                          {m.distanceKm} km
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
