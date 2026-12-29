import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Layers,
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
  getMapsConfig,
} from '../services/routeService';
import KeylessRouteFallback from './KeylessRouteFallback';

const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const SPEED_COLORS = {
  NORMAL: '#1FAA59',
  SLOW: '#F59E0B',
  TRAFFIC_JAM: '#E4483F',
};

const toValidPoint = (lat, lng) => {
  if (
    lat === null ||
    lat === undefined ||
    lat === '' ||
    lng === null ||
    lng === undefined ||
    lng === ''
  ) {
    return null;
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (
    !Number.isFinite(nLat) ||
    !Number.isFinite(nLng) ||
    (nLat === 0 && nLng === 0) ||
    nLat < -90 ||
    nLat > 90 ||
    nLng < -180 ||
    nLng > 180
  ) {
    return null;
  }
  return { lat: nLat, lng: nLng };
};

const haversineMeters = (a, b) => {
  if (!a || !b) return Infinity;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

const extractDurationSeconds = (durationMillis, fallbackDuration) => {
  if (Number.isFinite(Number(durationMillis)) && Number(durationMillis) > 0) {
    return Math.round(Number(durationMillis) / 1000);
  }
  if (typeof fallbackDuration === 'string' && fallbackDuration.endsWith('s')) {
    const parsed = Number.parseFloat(fallbackDuration.slice(0, -1));
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return 0;
};

const isQuotaError = (err) => {
  const msg = String(err?.message || err?.code || err || '');
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QuotaExceeded') ||
    msg.includes('OverQuotaMapError')
  );
};

const summarizeRouteObject = (route, index) => {
  const durationSeconds = extractDurationSeconds(
    route.durationMillis,
    route.duration
  );
  const staticDurationSeconds =
    extractDurationSeconds(route.staticDurationMillis, route.staticDuration) ||
    durationSeconds;
  const trafficDelaySeconds = Math.max(
    0,
    durationSeconds - staticDurationSeconds
  );

  const legs = Array.isArray(route.legs) ? route.legs : [];
  const steps = [];
  legs.forEach((leg) => {
    const legSteps = Array.isArray(leg.steps) ? leg.steps : [];
    legSteps.forEach((step) => {
      const instruction =
        step.instructions ||
        step.navigationInstruction?.instructions ||
        '';
      if (!instruction) return;
      steps.push({
        instruction,
        maneuver:
          step.maneuver || step.navigationInstruction?.maneuver || 'STRAIGHT',
        distanceMeters: Number(step.distanceMeters) || 0,
        durationSeconds: extractDurationSeconds(
          step.staticDurationMillis || step.durationMillis,
          step.staticDuration
        ),
      });
    });
  });

  const speedCounts = { NORMAL: 0, SLOW: 0, TRAFFIC_JAM: 0 };
  if (Array.isArray(route.speedPaths)) {
    route.speedPaths.forEach((segment) => {
      const speed = String(segment?.speed || 'NORMAL').toUpperCase();
      if (speed in speedCounts) {
        speedCounts[speed] += 1;
      }
    });
  }

  const routeLabels = Array.isArray(route.routeLabels) ? route.routeLabels : [];
  const hasCongestion =
    speedCounts.TRAFFIC_JAM > 0 || trafficDelaySeconds >= 360;
  const hasModerateTraffic =
    !hasCongestion && (speedCounts.SLOW > 0 || trafficDelaySeconds >= 120);

  return {
    index,
    description:
      route.description?.trim() ||
      (index === 0 ? 'Recommended primary corridor' : `Alternative route ${index}`),
    distanceMeters: Number(route.distanceMeters) || 0,
    durationSeconds,
    staticDurationSeconds,
    trafficDelaySeconds,
    isDefault: routeLabels.includes('DEFAULT_ROUTE'),
    warnings: Array.isArray(route.warnings) ? route.warnings : [],
    steps,
    trafficLevel: hasCongestion
      ? 'heavy'
      : hasModerateTraffic
      ? 'moderate'
      : 'clear',
    rawRoute: route,
  };
};

// --------------------------------------------------
// GOOGLE MAPS LIVE TRAFFIC LAYER CONTROLLER
// --------------------------------------------------

function TrafficLayerOverlay({ enabled }) {
  const map = useMap();

  useEffect(() => {
    if (!map || !window.google?.maps?.TrafficLayer) return undefined;

    const trafficLayer = new window.google.maps.TrafficLayer();
    trafficLayer.setMap(enabled ? map : null);

    return () => {
      trafficLayer.setMap(null);
    };
  }, [map, enabled]);

  return null;
}

// --------------------------------------------------
// ROUTES API COMPUTATION + TRAFFIC POLYLINE LAYER
// --------------------------------------------------

function RoutesComputationLayer({
  origin,
  destination,
  intermediates,
  avoidTolls,
  avoidHighways,
  refreshNonce,
  selectedIndex,
  onRoutesComputed,
  onSelectRoute,
  onLoadingChange,
  onErrorChange,
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef([]);
  const rawRoutesRef = useRef([]);
  const lastQueryRef = useRef({
    key: '',
    origin: null,
    timestamp: 0,
  });

  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((line) => {
      try {
        line.setMap(null);
      } catch {
        // Ignore already-detached polylines
      }
    });
    polylinesRef.current = [];
  }, []);

  const drawRoutesOnMap = useCallback(
    (rawRoutes, activeIdx) => {
      if (!map || !window.google?.maps) return;
      clearPolylines();

      if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) return;

      const created = [];

      // 1. Draw unselected alternative routes underneath (clickable)
      rawRoutes.forEach((rawRoute, idx) => {
        if (idx === activeIdx) return;

        let altLines = [];
        if (typeof rawRoute.createPolylines === 'function') {
          try {
            altLines = rawRoute.createPolylines({
              polylineOptions: {
                strokeColor: '#64748B',
                strokeOpacity: 0.55,
                strokeWeight: 5,
                zIndex: 2,
                clickable: true,
              },
            });
          } catch {
            altLines = [];
          }
        }

        if (altLines.length === 0 && Array.isArray(rawRoute.path) && rawRoute.path.length > 1) {
          altLines = [
            new window.google.maps.Polyline({
              path: rawRoute.path,
              strokeColor: '#64748B',
              strokeOpacity: 0.55,
              strokeWeight: 5,
              zIndex: 2,
              clickable: true,
            }),
          ];
        }

        altLines.forEach((line) => {
          line.setMap(map);
          line.addListener('click', () => onSelectRoute(idx));
          created.push(line);
        });
      });

      // 2. Draw selected route with dark casing + traffic-speed colored segments
      const selected = rawRoutes[activeIdx] || rawRoutes[0];
      if (!selected) return;

      const basePath = Array.isArray(selected.path) ? selected.path : [];
      if (basePath.length > 1) {
        const casingLine = new window.google.maps.Polyline({
          path: basePath,
          strokeColor: '#15140F',
          strokeOpacity: 0.85,
          strokeWeight: 8,
          zIndex: 4,
          clickable: false,
        });
        casingLine.setMap(map);
        created.push(casingLine);
      }

      const speedPaths = Array.isArray(selected.speedPaths)
        ? selected.speedPaths
        : [];

      if (speedPaths.length > 0) {
        speedPaths.forEach((segment) => {
          const segPath = Array.isArray(segment?.path) ? segment.path : [];
          if (segPath.length < 2) return;
          const speedKey = String(segment?.speed || 'NORMAL').toUpperCase();
          const segColor = SPEED_COLORS[speedKey] || '#FFC900';

          const segLine = new window.google.maps.Polyline({
            path: segPath,
            strokeColor: segColor,
            strokeOpacity: 1,
            strokeWeight: 5,
            zIndex: 5,
            clickable: false,
          });
          segLine.setMap(map);
          created.push(segLine);
        });
      } else if (typeof selected.createPolylines === 'function') {
        try {
          const primaryLines = selected.createPolylines({
            polylineOptions: {
              strokeColor: '#FFC900',
              strokeOpacity: 1,
              strokeWeight: 5,
              zIndex: 5,
            },
          });
          primaryLines.forEach((line) => {
            line.setMap(map);
            created.push(line);
          });
        } catch {
          if (basePath.length > 1) {
            const fallbackLine = new window.google.maps.Polyline({
              path: basePath,
              strokeColor: '#FFC900',
              strokeOpacity: 1,
              strokeWeight: 5,
              zIndex: 5,
            });
            fallbackLine.setMap(map);
            created.push(fallbackLine);
          }
        }
      } else if (basePath.length > 1) {
        const fallbackLine = new window.google.maps.Polyline({
          path: basePath,
          strokeColor: '#FFC900',
          strokeOpacity: 1,
          strokeWeight: 5,
          zIndex: 5,
        });
        fallbackLine.setMap(map);
        created.push(fallbackLine);
      }

      polylinesRef.current = created;

      // 3. Fit viewport cleanly to selected route
      if (selected.viewport) {
        map.fitBounds(selected.viewport, {
          top: 44,
          right: 44,
          bottom: 44,
          left: 44,
        });
      } else if (basePath.length > 1 && window.google?.maps?.LatLngBounds) {
        const bounds = new window.google.maps.LatLngBounds();
        basePath.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { top: 44, right: 44, bottom: 44, left: 44 });
      }
    },
    [map, clearPolylines, onSelectRoute]
  );

  // Redraw whenever active route selection changes
  useEffect(() => {
    if (rawRoutesRef.current.length > 0) {
      drawRoutesOnMap(rawRoutesRef.current, selectedIndex);
    }
  }, [selectedIndex, drawRoutesOnMap]);

  // Compute routes using modern Google Maps JS SDK Route.computeRoutes
  useEffect(() => {
    if (!routesLib?.Route || !map || !origin || !destination) return undefined;

    const structuralKey = JSON.stringify({
      destination,
      intermediates,
      avoidTolls,
      avoidHighways,
      refreshNonce,
    });

    const now = Date.now();
    const prev = lastQueryRef.current;
    const isStructuralChange = prev.key !== structuralKey;

    if (!isStructuralChange && prev.origin) {
      const movedMeters = haversineMeters(prev.origin, origin);
      const elapsedMs = now - prev.timestamp;
      // Conserve quota while driving: recalculate only after >=300m AND >=90s
      if (movedMeters < 300 || elapsedMs < 90_000) {
        return undefined;
      }
    }

    let cancelled = false;
    onLoadingChange(true);
    onErrorChange('');

    const runCompute = async () => {
      try {
        const hasIntermediates =
          Array.isArray(intermediates) && intermediates.length > 0;

        const request = {
          origin: { lat: origin.lat, lng: origin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
          computeAlternativeRoutes: !hasIntermediates,
          extraComputations: ['TRAFFIC_ON_POLYLINE'],
          routeModifiers: {
            avoidTolls: Boolean(avoidTolls),
            avoidHighways: Boolean(avoidHighways),
          },
          fields: [
            'path',
            'distanceMeters',
            'durationMillis',
            'staticDurationMillis',
            'description',
            'routeLabels',
            'speedPaths',
            'viewport',
            'legs',
            'warnings',
          ],
        };

        if (hasIntermediates) {
          request.intermediates = intermediates.map((pt) => ({
            location: { lat: pt.lat, lng: pt.lng },
          }));
        }

        const result = await routesLib.Route.computeRoutes(request);
        if (cancelled) return;

        const routesList = Array.isArray(result?.routes) ? result.routes : [];
        if (routesList.length === 0) {
          rawRoutesRef.current = [];
          clearPolylines();
          onRoutesComputed([]);
          onErrorChange('No drivable cargo route found for these coordinates.');
          return;
        }

        const summaries = routesList
          .map((r, i) => summarizeRouteObject(r, i))
          .sort((a, b) => a.durationSeconds - b.durationSeconds);

        const sortedRaw = summaries.map((s) => s.rawRoute);
        rawRoutesRef.current = sortedRaw;
        lastQueryRef.current = {
          key: structuralKey,
          origin,
          timestamp: Date.now(),
        };

        onRoutesComputed(summaries);
        drawRoutesOnMap(sortedRaw, 0);
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onErrorChange(
            'Daily route optimization quota reached. Live routing will resume after quota reset or billing setup.'
          );
        } else {
          onErrorChange(
            err?.message || 'Unable to compute real-time traffic route right now.'
          );
        }
      } finally {
        if (!cancelled) {
          onLoadingChange(false);
        }
      }
    };

    runCompute();

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    map,
    origin?.lat,
    origin?.lng,
    destination?.lat,
    destination?.lng,
    intermediates,
    avoidTolls,
    avoidHighways,
    refreshNonce,
    clearPolylines,
    drawRoutesOnMap,
    onRoutesComputed,
    onLoadingChange,
    onErrorChange,
  ]);

  useEffect(() => clearPolylines, [clearPolylines]);

  return null;
}

// --------------------------------------------------
// MAIN DRIVER ROUTE OPTIMIZER COMPONENT
// --------------------------------------------------

export default function DriverRouteOptimizer({
  trip,
  driverLocation = null,
  isPreview = false,
  onClosePreview = null,
  viewerRole = 'driver',
}) {
  const isTrackingViewer = viewerRole === 'customer' || viewerRole === 'admin';
  const [mapsApiKey, setMapsApiKey] = useState('');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [showTrafficLayer, setShowTrafficLayer] = useState(true);
  const [mapStyle, setMapStyle] = useState('roadmap');
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);
  const [useFullTrip, setUseFullTrip] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [routes, setRoutes] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    let active = true;
    getMapsConfig().then((cfg) => {
      if (!active) return;
      setMapsApiKey(cfg.mapsApiKey || '');
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Reset route state when switching to a different booking
  useEffect(() => {
    setRoutes([]);
    setSelectedIndex(0);
    setRouteError('');
    setShowSteps(false);
    setUseFullTrip(false);
  }, [trip?.id, trip?.status]);

  const pickup = useMemo(
    () =>
      toValidPoint(
        trip?.pickup_lat ?? trip?.pickup_latitude,
        trip?.pickup_lng ?? trip?.pickup_longitude
      ),
    [
      trip?.pickup_lat,
      trip?.pickup_latitude,
      trip?.pickup_lng,
      trip?.pickup_longitude,
    ]
  );

  const drop = useMemo(
    () =>
      toValidPoint(
        trip?.drop_lat ?? trip?.drop_latitude,
        trip?.drop_lng ?? trip?.drop_longitude
      ),
    [
      trip?.drop_lat,
      trip?.drop_latitude,
      trip?.drop_lng,
      trip?.drop_longitude,
    ]
  );

  const stopPoints = useMemo(() => {
    let raw = trip?.stops;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        raw = JSON.parse(raw);
      } catch {
        raw = [];
      }
    }
    if (!Array.isArray(raw)) return [];
    return raw
      .map((s) => {
        const pt = toValidPoint(s?.lat, s?.lng);
        return pt ? { ...pt, address: s?.address || '' } : null;
      })
      .filter(Boolean);
  }, [trip?.stops]);

  const driverPoint = useMemo(
    () => toValidPoint(driverLocation?.lat, driverLocation?.lng),
    [driverLocation?.lat, driverLocation?.lng]
  );

  // Determine origin, destination, and optional intermediate pickup/multi-stop waypoints
  const routingSpec = useMemo(() => {
    const canCombineFullTrip =
      Boolean(driverPoint && pickup && drop) &&
      (isPreview || trip?.status === 'accepted');

    if (isPreview) {
      if (useFullTrip && canCombineFullTrip) {
        return {
          origin: driverPoint,
          destination: drop,
          intermediates: [pickup, ...stopPoints],
          phaseLabel: 'Full Trip Preview (You → Pickup → Drop)',
          canToggleFullTrip: true,
        };
      }
      return {
        origin: pickup,
        destination: drop,
        intermediates: stopPoints,
        phaseLabel: 'Cargo Corridor Preview (Pickup → Drop)',
        canToggleFullTrip: canCombineFullTrip,
      };
    }

    if (trip?.status === 'picked_up') {
      return {
        origin: driverPoint || pickup,
        destination: drop,
        intermediates: stopPoints,
        phaseLabel: driverPoint
          ? 'Optimal Delivery Route (Live GPS → Drop)'
          : 'Optimal Delivery Route (Pickup → Drop)',
        canToggleFullTrip: false,
      };
    }

    // Accepted trip (en route to pickup)
    if (useFullTrip && canCombineFullTrip) {
      return {
        origin: driverPoint,
        destination: drop,
        intermediates: [pickup, ...stopPoints],
        phaseLabel: isTrackingViewer
          ? 'Full Trip Route (Driver → Pickup → Drop)'
          : 'Full Trip Optimization (You → Pickup → Drop)',
        canToggleFullTrip: true,
      };
    }

    if (driverPoint && pickup) {
      return {
        origin: driverPoint,
        destination: pickup,
        intermediates: [],
        phaseLabel: 'Optimal Pickup Route (Live GPS → Pickup)',
        canToggleFullTrip: canCombineFullTrip,
      };
    }

    return {
      origin: pickup,
      destination: drop,
      intermediates: stopPoints,
      phaseLabel: 'Optimal Cargo Route (Pickup → Drop)',
      canToggleFullTrip: false,
    };
  }, [
    driverPoint,
    pickup,
    drop,
    stopPoints,
    isPreview,
    trip?.status,
    useFullTrip,
    isTrackingViewer,
  ]);

  const handleRoutesComputed = useCallback((computedRoutes) => {
    setRoutes(computedRoutes);
    setSelectedIndex(0);
    setLastUpdatedAt(new Date());
  }, []);

  const selectedRoute = routes[selectedIndex] || routes[0] || null;
  const fastestRoute = routes[0] || null;

  // Calculate maximum time saved vs the slowest alternate route returned
  const timeSavedSeconds = useMemo(() => {
    if (routes.length < 2 || !fastestRoute) return 0;
    const slowest = Math.max(...routes.map((r) => r.durationSeconds));
    return Math.max(0, slowest - fastestRoute.durationSeconds);
  }, [routes, fastestRoute]);

  const defaultCenter =
    driverPoint || pickup || drop || { lat: 28.6139, lng: 77.209 };

  const externalNavUrl = useMemo(
    () =>
      buildGoogleMapsDirectionsUrl({
        origin: routingSpec.origin,
        destination: routingSpec.destination,
        waypoints: routingSpec.intermediates,
        avoidTolls,
        avoidHighways,
      }),
    [routingSpec, avoidTolls, avoidHighways]
  );

  if (!trip) return null;

  if ((configLoaded && !mapsApiKey) || mapsQuotaExceeded) {
    return (
      <KeylessRouteFallback
        trip={trip}
        driverPoint={driverPoint}
        pickup={pickup}
        drop={drop}
        origin={routingSpec.origin}
        destination={routingSpec.destination}
        phaseLabel={routingSpec.phaseLabel}
        isPreview={isPreview}
        onClosePreview={onClosePreview}
      />
    );
  }

  const hasValidCoordinates = Boolean(
    routingSpec.origin && routingSpec.destination
  );

  const trafficStatus = (() => {
    if (!selectedRoute) {
      return {
        label: loading ? 'Analyzing live traffic…' : 'Ready to optimize',
        dotClass: 'bg-brand-yellow',
        textClass: 'text-muted',
      };
    }
    if (selectedRoute.trafficLevel === 'heavy') {
      return {
        label:
          selectedRoute.trafficDelaySeconds >= 60
            ? `Heavy congestion (+${Math.round(
                selectedRoute.trafficDelaySeconds / 60
              )} min)`
            : 'Heavy traffic ahead',
        dotClass: 'bg-danger',
        textClass: 'text-danger',
      };
    }
    if (selectedRoute.trafficLevel === 'moderate') {
      return {
        label:
          selectedRoute.trafficDelaySeconds >= 60
            ? `Moderate traffic (+${Math.round(
                selectedRoute.trafficDelaySeconds / 60
              )} min)`
            : 'Moderate traffic',
        dotClass: 'bg-amber-500',
        textClass: 'text-amber-600 dark:text-amber-400',
      };
    }
    return {
      label: 'Clear traffic flow',
      dotClass: 'bg-success',
      textClass: 'text-success',
    };
  })();

  return (
    <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-black/10 dark:border-white/12 mb-4">
      {/* HEADER BAR */}
      <div className="px-5 pt-4 pb-3 border-b border-black/8 dark:border-white/10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <RouteIcon className="w-4 h-4 text-brand-black shrink-0" />
            <h3 className="font-display font-bold text-base text-brand-black truncate">
              {isPreview
                ? `Traffic Route Preview · #${trip.id}`
                : isTrackingViewer
                ? 'Live Route & Traffic Tracking'
                : 'Smart Traffic Route Optimizer'}
            </h3>
            {isTrackingViewer && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success shrink-0">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">{routingSpec.phaseLabel}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={loading || !hasValidCoordinates || !mapsApiKey}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-alt hover:bg-black/10 dark:hover:bg-white/10 text-xs font-display font-bold text-brand-black transition-colors disabled:opacity-50"
            title="Re-optimize route with latest traffic"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span className="whitespace-nowrap">
              {isTrackingViewer ? 'Sync Route' : 'Re-optimize'}
            </span>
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

      {/* LIVE TRAFFIC METRICS STRIP */}
      <div className="px-5 py-4 bg-surface-alt/55 dark:bg-surface-alt/40 border-b border-black/8 dark:border-white/10">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span
                className={`w-2 h-2 rounded-full ${trafficStatus.dotClass} ${
                  loading ? 'animate-pulse' : ''
                }`}
              />
              <span className={trafficStatus.textClass}>
                {trafficStatus.label}
              </span>
            </div>

            <div className="flex items-baseline gap-2.5 mt-1">
              <span className="text-3xl font-display font-extrabold text-brand-black tabular-nums">
                {selectedRoute
                  ? formatDuration(selectedRoute.durationSeconds)
                  : loading
                  ? 'Calculating…'
                  : '--'}
              </span>
              {selectedRoute && (
                <span className="text-sm font-display font-bold text-muted tabular-nums">
                  {formatDistance(selectedRoute.distanceMeters)}
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">
              Est. Arrival
            </p>
            <p className="font-display font-extrabold text-lg text-brand-black tabular-nums mt-0.5">
              {selectedRoute
                ? getArrivalTime(selectedRoute.durationSeconds)
                : '--'}
            </p>
          </div>
        </div>

        {/* TRAFFIC SAVINGS / SELECTED CORRIDOR LINE */}
        {selectedRoute && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2.5 border-t border-black/8 dark:border-white/10">
            <span className="text-brand-black font-medium truncate">
              Via{' '}
              <strong className="font-display font-bold">
                {selectedRoute.description}
              </strong>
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

        {/* ROUTE MODIFIER CONTROLS */}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            type="button"
            onClick={() => setShowTrafficLayer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-bold border transition-colors whitespace-nowrap ${
              showTrafficLayer
                ? 'bg-brand-yellow border-brand-yellow text-[#15140F]'
                : 'bg-white border-black/15 dark:border-white/15 text-brand-black'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Live Traffic
          </button>

          <button
            type="button"
            onClick={() => setAvoidTolls((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-bold border transition-colors whitespace-nowrap ${
              avoidTolls
                ? 'bg-brand-black border-brand-black text-white dark:bg-brand-yellow dark:border-brand-yellow dark:text-[#15140F]'
                : 'bg-white border-black/15 dark:border-white/15 text-brand-black'
            }`}
          >
            Avoid Tolls
          </button>

          <button
            type="button"
            onClick={() => setAvoidHighways((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-bold border transition-colors whitespace-nowrap ${
              avoidHighways
                ? 'bg-brand-black border-brand-black text-white dark:bg-brand-yellow dark:border-brand-yellow dark:text-[#15140F]'
                : 'bg-white border-black/15 dark:border-white/15 text-brand-black'
            }`}
          >
            Avoid Highways
          </button>

          {routingSpec.canToggleFullTrip && (
            <button
              type="button"
              onClick={() => setUseFullTrip((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-bold border transition-colors whitespace-nowrap ${
                useFullTrip
                  ? 'bg-brand-black border-brand-black text-white dark:bg-brand-yellow dark:border-brand-yellow dark:text-[#15140F]'
                  : 'bg-white border-black/15 dark:border-white/15 text-brand-black'
              }`}
            >
              {useFullTrip ? 'Full Trip (Pickup → Drop)' : 'Next Stop Only'}
            </button>
          )}
        </div>
      </div>

      {/* ROUTE ERROR NOTICE */}
      {routeError && (
        <div className="mx-5 mt-3 bg-danger/10 border border-danger/25 rounded-xl px-3.5 py-2.5 flex items-start gap-2 text-xs text-danger">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{routeError}</span>
        </div>
      )}

      {/* INTERACTIVE GOOGLE MAP */}
      <div className="h-[360px] w-full relative overflow-hidden bg-surface-alt mt-3">
        {!configLoaded ? (
          <div className="h-full flex flex-col items-center justify-center text-muted gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-brand-black" />
            <p className="text-xs font-medium">Loading traffic map…</p>
          </div>
        ) : !mapsApiKey ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <MapPin className="w-9 h-9 text-muted mb-2" />
            <p className="font-display font-bold text-sm text-brand-black">
              Google Maps API key required
            </p>
            <p className="text-xs text-muted mt-1 max-w-xs">
              Configure GOOGLE_MAPS_API_KEY in the server environment to enable live traffic-aware route optimization.
            </p>
          </div>
        ) : !hasValidCoordinates ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <MapPin className="w-9 h-9 text-muted mb-2" />
            <p className="font-display font-bold text-sm text-brand-black">
              Booking coordinates unavailable
            </p>
            <p className="text-xs text-muted mt-1">
              Valid pickup and drop coordinates are needed to calculate traffic routes.
            </p>
          </div>
        ) : (
          <APIProvider
            apiKey={mapsApiKey}
            language="en"
            region="IN"
            libraries={['routes']}
          >
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
              defaultCenter={defaultCenter}
              defaultZoom={13}
              mapTypeId={mapStyle}
              gestureHandling="greedy"
              mapTypeControl={false}
              streetViewControl={false}
              fullscreenControl={true}
              className="w-full h-full"
            >
              <TrafficLayerOverlay enabled={showTrafficLayer} />

              <RoutesComputationLayer
                origin={routingSpec.origin}
                destination={routingSpec.destination}
                intermediates={routingSpec.intermediates}
                avoidTolls={avoidTolls}
                avoidHighways={avoidHighways}
                refreshNonce={refreshNonce}
                selectedIndex={selectedIndex}
                onRoutesComputed={handleRoutesComputed}
                onSelectRoute={setSelectedIndex}
                onLoadingChange={setLoading}
                onErrorChange={setRouteError}
              />

              {driverPoint && (
                <AdvancedMarker
                  position={driverPoint}
                  title={isTrackingViewer ? 'Driver Live Location' : 'Your Vehicle'}
                >
                  <Pin
                    background="#1FAA59"
                    borderColor="#FFFFFF"
                    glyphColor="#FFFFFF"
                    scale={1.1}
                  />
                </AdvancedMarker>
              )}

              {pickup && (
                <AdvancedMarker
                  position={pickup}
                  title={`Pickup: ${trip.pickup_address || ''}`}
                >
                  <Pin
                    background="#FFC900"
                    borderColor="#15140F"
                    glyphColor="#15140F"
                    glyphText="P"
                  />
                </AdvancedMarker>
              )}

              {stopPoints.map((stop, idx) => (
                <AdvancedMarker
                  key={`route-stop-${idx}`}
                  position={{ lat: stop.lat, lng: stop.lng }}
                  title={`Stop ${idx + 1}: ${stop.address || ''}`}
                >
                  <Pin
                    background="#FFC900"
                    borderColor="#15140F"
                    glyphColor="#15140F"
                    glyphText={String(idx + 1)}
                    scale={0.9}
                  />
                </AdvancedMarker>
              ))}

              {drop && (
                <AdvancedMarker
                  position={drop}
                  title={`Drop: ${trip.drop_address || ''}`}
                >
                  <Pin
                    background="#15140F"
                    borderColor="#FFC900"
                    glyphColor="#FFC900"
                    glyphText="D"
                  />
                </AdvancedMarker>
              )}
            </GoogleMap>
          </APIProvider>
        )}

        {mapsApiKey && hasValidCoordinates && (
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1 p-1 rounded-xl bg-white/95 dark:bg-[#14161D]/95 border border-black/15 dark:border-white/20 shadow-md backdrop-blur-sm">
            {[
              { id: 'roadmap', label: 'Standard' },
              { id: 'hybrid', label: 'Satellite' },
              { id: 'terrain', label: 'Terrain' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setMapStyle(option.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-display font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  mapStyle === option.id
                    ? 'bg-brand-yellow text-[#15140F]'
                    : 'text-brand-black hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {loading && mapsApiKey && hasValidCoordinates && (
          <div className="absolute bottom-3 left-3 z-10 bg-white/95 dark:bg-[#14161D]/95 border border-black/10 dark:border-white/15 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2 text-xs font-display font-bold text-brand-black">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-black" />
            Optimizing for live traffic…
          </div>
        )}
      </div>

      {/* TRAFFIC & MARKER LEGEND */}
      <div className="px-5 py-3 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1.5 rounded-full bg-[#1FAA59]" />
          Clear
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1.5 rounded-full bg-[#F59E0B]" />
          Slow
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1.5 rounded-full bg-[#E4483F]" />
          Congested
        </span>
        {driverPoint && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1FAA59] border border-white shadow-xs" />
            Driver Live
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-brand-yellow border border-brand-black" />
          Pickup (P)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#15140F] border border-brand-yellow" />
          Drop (D)
        </span>
      </div>

      {/* ALTERNATIVE ROUTES COMPARISON */}
      {routes.length > 1 && (
        <div className="px-5 py-4 border-b border-black/8 dark:border-white/10">
          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-muted mb-2.5">
            Compare Traffic-Aware Routes ({routes.length})
          </p>

          <div className="space-y-2">
            {routes.map((rt, idx) => {
              const isSelected = idx === selectedIndex;
              const deltaSeconds = fastestRoute
                ? rt.durationSeconds - fastestRoute.durationSeconds
                : 0;
              const deltaMinutes = Math.round(deltaSeconds / 60);

              return (
                <button
                  key={`${rt.description}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`w-full text-left rounded-2xl px-3.5 py-3 border transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-brand-yellow/18 border-brand-yellow'
                      : 'bg-surface-alt/60 border-transparent hover:border-black/15 dark:hover:border-white/15'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-brand-black truncate">
                        {rt.description}
                      </span>
                      {idx === 0 && (
                        <span className="text-[11px] font-display font-bold text-success whitespace-nowrap">
                          · Fastest
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-0.5 tabular-nums">
                      {formatDistance(rt.distanceMeters)}
                      {rt.trafficDelaySeconds >= 60
                        ? ` · +${Math.round(
                            rt.trafficDelaySeconds / 60
                          )} min traffic`
                        : ' · Clear flow'}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-display font-extrabold text-sm text-brand-black tabular-nums">
                      {formatDuration(rt.durationSeconds)}
                    </p>
                    <p
                      className={`text-[11px] font-semibold tabular-nums ${
                        deltaMinutes > 0 ? 'text-muted' : 'text-success'
                      }`}
                    >
                      {deltaMinutes > 0
                        ? `+${deltaMinutes} min`
                        : 'Optimal'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TURN-BY-TURN MANEUVERS DRAWER */}
      {selectedRoute?.steps?.length > 0 && (
        <div className="border-b border-black/8 dark:border-white/10">
          <button
            type="button"
            onClick={() => setShowSteps((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-surface-alt/50 transition-colors"
          >
            <span className="text-xs font-display font-bold text-brand-black flex items-center gap-2">
              <Navigation className="w-3.5 h-3.5" />
              Turn-by-turn directions ({selectedRoute.steps.length} steps)
            </span>
            {showSteps ? (
              <ChevronUp className="w-4 h-4 text-muted" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted" />
            )}
          </button>

          {showSteps && (
            <ol className="px-5 pb-4 space-y-2 max-h-60 overflow-y-auto divide-y divide-black/6 dark:divide-white/8">
              {selectedRoute.steps.map((step, idx) => (
                <li
                  key={`step-${idx}`}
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

      {/* EXTERNAL TURN-BY-TURN LAUNCHER */}
      {hasValidCoordinates && (
        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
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
            Open in Google Maps
          </a>
        </div>
      )}
    </div>
  );
}
