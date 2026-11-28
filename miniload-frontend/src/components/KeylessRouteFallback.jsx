import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  buildGoogleMapsDirectionsUrl,
  formatDistance,
  formatDuration,
  getArrivalTime,
  getRoute,
} from '../services/routeService';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const createPinIcon = (bg, border, textColor, label) =>
  L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:50%;background:${bg};border:3px solid ${border};color:${textColor};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;box-shadow:0 3px 10px rgba(0,0,0,0.28);">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const pickupIcon = createPinIcon('#FFC900', '#15140F', '#15140F', 'P');
const dropIcon = createPinIcon('#15140F', '#FFC900', '#FFC900', 'D');
const driverPinIcon = createPinIcon('#1FAA59', '#FFFFFF', '#FFFFFF', '●');

function FitBoundsHelper({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }, [map, points]);

  return null;
}

const formatOsrmStep = (step) => {
  const modifier = step?.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const type = step?.maneuver?.type || 'continue';
  const road = step?.name ? ` onto ${step.name}` : '';
  const verb =
    type === 'depart'
      ? 'Start'
      : type === 'arrive'
      ? 'Arrive at destination'
      : type === 'turn'
      ? `Turn${modifier}`
      : type === 'roundabout'
      ? 'Enter roundabout'
      : `Continue${modifier}`;
  return type === 'arrive' ? verb : `${verb}${road}`.trim();
};

export default function KeylessRouteFallback({
  trip,
  driverPoint,
  pickup,
  drop,
  origin,
  destination,
  phaseLabel,
  isPreview = false,
  onClosePreview = null,
}) {
  const [routes, setRoutes] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [showSteps, setShowSteps] = useState(false);

  const computeRoutes = useCallback(async () => {
    if (!origin || !destination) return;
    setLoading(true);
    setError('');

    try {
      const results = await getRoute({
        start: origin,
        end: destination,
        alternatives: true,
      });

      const sorted = [...results].sort((a, b) => a.duration - b.duration);
      setRoutes(sorted);
      setSelectedIndex(0);
      setLastUpdatedAt(new Date());
    } catch (err) {
      setError(err?.message || 'Unable to compute road route right now.');
      setRoutes([]);
    } finally {
      setLoading(false);
    }
  }, [origin, destination]);

  useEffect(() => {
    computeRoutes();
  }, [computeRoutes, trip?.id, trip?.status]);

  const selectedRoute = routes[selectedIndex] || routes[0] || null;
  const fastestRoute = routes[0] || null;

  const timeSavedSeconds = useMemo(() => {
    if (routes.length < 2 || !fastestRoute) return 0;
    const slowest = Math.max(...routes.map((r) => r.duration));
    return Math.max(0, slowest - fastestRoute.duration);
  }, [routes, fastestRoute]);

  const boundsPoints = useMemo(() => {
    if (selectedRoute?.geometry?.length > 1) {
      return selectedRoute.geometry;
    }
    const pts = [];
    if (driverPoint) pts.push([driverPoint.lat, driverPoint.lng]);
    if (pickup) pts.push([pickup.lat, pickup.lng]);
    if (drop) pts.push([drop.lat, drop.lng]);
    return pts;
  }, [selectedRoute, driverPoint, pickup, drop]);

  const mapCenter = origin || pickup || drop || { lat: 28.6139, lng: 77.209 };

  const externalNavUrl = useMemo(
    () => buildGoogleMapsDirectionsUrl({ origin, destination }),
    [origin, destination]
  );

  const formattedSteps = useMemo(() => {
    if (!selectedRoute?.steps?.length) return [];
    return selectedRoute.steps.map((step) => ({
      instruction: formatOsrmStep(step),
      distanceMeters: Number(step.distance) || 0,
    }));
  }, [selectedRoute]);

  return (
    <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-black/10 dark:border-white/12 mb-4">
      {/* HEADER */}
      <div className="px-5 pt-4 pb-3 border-b border-black/8 dark:border-white/10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <RouteIcon className="w-4 h-4 text-brand-black shrink-0" />
            <h3 className="font-display font-bold text-base text-brand-black truncate">
              {isPreview
                ? `Route Preview · #${trip.id}`
                : 'Smart Route Optimizer (OpenStreetMap)'}
            </h3>
          </div>
          <p className="text-xs text-muted mt-0.5">{phaseLabel}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={computeRoutes}
            disabled={loading || !origin || !destination}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-alt hover:bg-black/10 dark:hover:bg-white/10 text-xs font-display font-bold text-brand-black transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="whitespace-nowrap">Recalculate</span>
          </button>

          {isPreview && onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              aria-label="Close route preview"
              className="w-8 h-8 rounded-xl bg-surface-alt hover:bg-black/10 dark:hover:bg-white/10 text-brand-black flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* METRICS STRIP */}
      <div className="px-5 py-4 bg-surface-alt/55 dark:bg-surface-alt/40 border-b border-black/8 dark:border-white/10">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
              <span className="w-2 h-2 rounded-full bg-success" />
              <span>Free Open-Source Road Routing</span>
            </div>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span className="text-3xl font-display font-extrabold text-brand-black tabular-nums">
                {selectedRoute
                  ? formatDuration(selectedRoute.duration)
                  : loading
                  ? 'Calculating…'
                  : '--'}
              </span>
              {selectedRoute && (
                <span className="text-sm font-display font-bold text-muted tabular-nums">
                  {formatDistance(selectedRoute.distance)}
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">
              Est. Arrival
            </p>
            <p className="font-display font-extrabold text-lg text-brand-black tabular-nums mt-0.5">
              {selectedRoute ? getArrivalTime(selectedRoute.duration) : '--'}
            </p>
          </div>
        </div>

        {selectedRoute && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2.5 border-t border-black/8 dark:border-white/10">
            <span className="text-brand-black font-medium">
              {selectedIndex === 0
                ? 'Fastest road corridor selected automatically'
                : `Alternative corridor #${selectedIndex + 1}`}
            </span>

            {selectedIndex === 0 && timeSavedSeconds >= 60 ? (
              <span className="inline-flex items-center gap-1 font-display font-bold text-success whitespace-nowrap tabular-nums">
                <TrendingDown className="w-3.5 h-3.5" />
                Saves {Math.round(timeSavedSeconds / 60)} min vs alternate
              </span>
            ) : lastUpdatedAt ? (
              <span className="inline-flex items-center gap-1 text-muted whitespace-nowrap tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                Updated{' '}
                {lastUpdatedAt.toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {error && (
        <div className="mx-5 mt-3 bg-danger/10 border border-danger/25 rounded-xl px-3.5 py-2.5 flex items-start gap-2 text-xs text-danger">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* OPENSTREETMAP MAP */}
      <div className="h-[340px] w-full relative z-0 isolate overflow-hidden bg-surface-alt mt-3">
        {origin && destination ? (
          <MapContainer
            center={[mapCenter.lat, mapCenter.lng]}
            zoom={13}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBoundsHelper points={boundsPoints} />

            {routes.map((rt, idx) =>
              idx !== selectedIndex && rt.geometry?.length > 1 ? (
                <Polyline
                  key={`alt-${idx}`}
                  positions={rt.geometry}
                  pathOptions={{
                    color: '#64748B',
                    weight: 5,
                    opacity: 0.55,
                  }}
                  eventHandlers={{
                    click: () => setSelectedIndex(idx),
                  }}
                />
              ) : null
            )}

            {selectedRoute?.geometry?.length > 1 && (
              <>
                <Polyline
                  positions={selectedRoute.geometry}
                  pathOptions={{
                    color: '#15140F',
                    weight: 8,
                    opacity: 0.85,
                  }}
                />
                <Polyline
                  positions={selectedRoute.geometry}
                  pathOptions={{
                    color: '#FFC900',
                    weight: 5,
                    opacity: 1,
                  }}
                />
              </>
            )}

            {driverPoint && (
              <Marker
                position={[driverPoint.lat, driverPoint.lng]}
                icon={driverPinIcon}
              >
                <Popup>Your current location</Popup>
              </Marker>
            )}

            {pickup && (
              <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon}>
                <Popup>
                  <strong>Pickup:</strong> {trip.pickup_address}
                </Popup>
              </Marker>
            )}

            {drop && (
              <Marker position={[drop.lat, drop.lng]} icon={dropIcon}>
                <Popup>
                  <strong>Drop:</strong> {trip.drop_address}
                </Popup>
              </Marker>
            )}
          </MapContainer>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <MapPin className="w-9 h-9 text-muted mb-2" />
            <p className="font-display font-bold text-sm text-brand-black">
              Booking coordinates unavailable
            </p>
          </div>
        )}

        {loading && (
          <div className="absolute top-3 left-3 z-[400] bg-white/95 dark:bg-[#14161D]/95 border border-black/10 dark:border-white/15 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2 text-xs font-display font-bold text-brand-black">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Finding optimal route…
          </div>
        )}
      </div>

      {/* ALTERNATIVE ROUTES */}
      {routes.length > 1 && (
        <div className="px-5 py-4 border-t border-black/8 dark:border-white/10">
          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-muted mb-2.5">
            Compare Available Routes ({routes.length})
          </p>
          <div className="space-y-2">
            {routes.map((rt, idx) => {
              const isSelected = idx === selectedIndex;
              const deltaMinutes = fastestRoute
                ? Math.round((rt.duration - fastestRoute.duration) / 60)
                : 0;
              return (
                <button
                  key={`osrm-route-${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`w-full text-left rounded-2xl px-3.5 py-3 border transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-brand-yellow/18 border-brand-yellow'
                      : 'bg-surface-alt/60 border-transparent hover:border-black/15 dark:hover:border-white/15'
                  }`}
                >
                  <div>
                    <span className="font-display font-bold text-sm text-brand-black">
                      {idx === 0 ? 'Fastest Recommended Route' : `Alternative Route ${idx}`}
                    </span>
                    <p className="text-xs text-muted mt-0.5 tabular-nums">
                      {formatDistance(rt.distance)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display font-extrabold text-sm text-brand-black tabular-nums">
                      {formatDuration(rt.duration)}
                    </p>
                    <p
                      className={`text-[11px] font-semibold tabular-nums ${
                        deltaMinutes > 0 ? 'text-muted' : 'text-success'
                      }`}
                    >
                      {deltaMinutes > 0 ? `+${deltaMinutes} min` : 'Optimal'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TURN-BY-TURN STEPS */}
      {formattedSteps.length > 0 && (
        <div className="border-t border-black/8 dark:border-white/10">
          <button
            type="button"
            onClick={() => setShowSteps((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-surface-alt/50 transition-colors"
          >
            <span className="text-xs font-display font-bold text-brand-black flex items-center gap-2">
              <Navigation className="w-3.5 h-3.5" />
              Turn-by-turn directions ({formattedSteps.length} steps)
            </span>
            {showSteps ? (
              <ChevronUp className="w-4 h-4 text-muted" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted" />
            )}
          </button>

          {showSteps && (
            <ol className="px-5 pb-4 space-y-2 max-h-60 overflow-y-auto divide-y divide-black/6 dark:divide-white/8">
              {formattedSteps.map((step, idx) => (
                <li
                  key={`osrm-step-${idx}`}
                  className="pt-2 first:pt-0 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="font-display font-bold text-muted tabular-nums w-5 shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="text-brand-black leading-relaxed">
                      {step.instruction}
                    </span>
                  </div>
                  <span className="text-muted font-semibold tabular-nums whitespace-nowrap shrink-0">
                    {formatDistance(step.distanceMeters)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {/* EXTERNAL NAV */}
      {origin && destination && (
        <div className="px-5 py-3.5 border-t border-black/8 dark:border-white/10 flex items-center justify-between gap-3">
          <p className="text-xs text-muted truncate">
            {trip.pickup_address} → {trip.drop_address}
          </p>
          <a
            href={externalNavUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-xs whitespace-nowrap shrink-0 hover:brightness-95 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Navigation
          </a>
        </div>
      )}
    </div>
  );
}
