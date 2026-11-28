import express from 'express';
import { authenticateUser } from '../middlewares/authMiddleware.js';

const router = express.Router();

const ROUTES_API_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const isValidCoordinate = (point) => {
  if (!point || typeof point !== 'object') return false;
  const lat = Number(point.lat);
  const lng = Number(point.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};

const parseDurationSeconds = (durationStr) => {
  if (!durationStr || typeof durationStr !== 'string') return 0;
  const match = durationStr.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.round(Number(match[1])) : 0;
};

const getMapsApiKey = () =>
  process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';

// Runtime config endpoint so authenticated clients always obtain the active Maps JS key
router.get('/config', authenticateUser, (req, res) => {
  const apiKey = getMapsApiKey();
  return res.status(200).json({
    enabled: Boolean(apiKey),
    mapsApiKey: apiKey || null,
  });
});

// Server-side Google Maps Platform Routes API v2 proxy for traffic-aware route optimization
router.post('/optimize', authenticateUser, async (req, res) => {
  const apiKey = getMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({
      message: 'Google Maps Platform API key is not configured on the server.',
    });
  }

  const {
    origin,
    destination,
    intermediates = [],
    avoidTolls = false,
    avoidHighways = false,
    optimizeWaypointOrder = false,
  } = req.body || {};

  if (!isValidCoordinate(origin) || !isValidCoordinate(destination)) {
    return res.status(400).json({
      message: 'Valid origin and destination coordinates are required.',
    });
  }

  const safeIntermediates = Array.isArray(intermediates)
    ? intermediates.filter(isValidCoordinate).slice(0, 8)
    : [];

  const hasIntermediates = safeIntermediates.length > 0;
  const shouldOptimizeWaypoints = Boolean(optimizeWaypointOrder && safeIntermediates.length >= 2);

  // Per Routes API v2 rules: computeAlternativeRoutes cannot be combined with intermediate waypoints
  const requestBody = {
    origin: {
      location: {
        latLng: {
          latitude: Number(origin.lat),
          longitude: Number(origin.lng),
        },
      },
    },
    destination: {
      location: {
        latLng: {
          latitude: Number(destination.lat),
          longitude: Number(destination.lng),
        },
      },
    },
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
    computeAlternativeRoutes: !hasIntermediates,
    extraComputations: ['TRAFFIC_ON_POLYLINE', 'TOLLS'],
    routeModifiers: {
      avoidTolls: Boolean(avoidTolls),
      avoidHighways: Boolean(avoidHighways),
    },
    languageCode: 'en-IN',
    units: 'METRIC',
  };

  if (hasIntermediates) {
    requestBody.intermediates = safeIntermediates.map((pt) => ({
      location: {
        latLng: {
          latitude: Number(pt.lat),
          longitude: Number(pt.lng),
        },
      },
    }));
    if (shouldOptimizeWaypoints) {
      requestBody.optimizeWaypointOrder = true;
    }
  }

  const fieldMask = [
    'routes.duration',
    'routes.staticDuration',
    'routes.distanceMeters',
    'routes.description',
    'routes.routeLabels',
    'routes.warnings',
    'routes.polyline.encodedPolyline',
    'routes.viewport',
    'routes.travelAdvisory.speedReadingIntervals',
    'routes.travelAdvisory.tollInfo',
    'routes.legs.duration',
    'routes.legs.staticDuration',
    'routes.legs.distanceMeters',
    'routes.legs.steps.distanceMeters',
    'routes.legs.steps.staticDuration',
    'routes.legs.steps.navigationInstruction',
    'routes.optimizedIntermediateWaypointIndex',
  ].join(',');

  try {
    const response = await fetch(ROUTES_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID,
      },
      body: JSON.stringify(requestBody),
    });

    const payload = await response.json().catch(() => ({}));

    if (
      response.status === 429 ||
      payload?.error?.status === 'RESOURCE_EXHAUSTED'
    ) {
      return res.status(429).json({
        quotaExceeded: true,
        message: 'Google Maps Platform routing quota reached.',
      });
    }

    if (!response.ok) {
      console.error('Routes API v2 error:', response.status, payload?.error?.message || payload);
      return res.status(response.status >= 400 && response.status < 500 ? response.status : 502).json({
        message: payload?.error?.message || 'Unable to compute traffic-optimized route.',
      });
    }

    const routes = Array.isArray(payload.routes)
      ? payload.routes.map((route, index) => {
          const durationSeconds = parseDurationSeconds(route.duration);
          const staticDurationSeconds =
            parseDurationSeconds(route.staticDuration) || durationSeconds;
          const trafficDelaySeconds = Math.max(0, durationSeconds - staticDurationSeconds);

          const steps = (route.legs || []).flatMap((leg) =>
            (leg.steps || []).map((step) => ({
              instruction: step.navigationInstruction?.instructions || 'Continue straight',
              maneuver: step.navigationInstruction?.maneuver || 'STRAIGHT',
              distanceMeters: Number(step.distanceMeters) || 0,
              durationSeconds: parseDurationSeconds(step.staticDuration),
            }))
          );

          return {
            index,
            description: route.description || (index === 0 ? 'Fastest traffic-aware route' : `Alternative route ${index}`),
            routeLabels: Array.isArray(route.routeLabels) ? route.routeLabels : [],
            distanceMeters: Number(route.distanceMeters) || 0,
            durationSeconds,
            staticDurationSeconds,
            trafficDelaySeconds,
            encodedPolyline: route.polyline?.encodedPolyline || '',
            speedReadingIntervals: route.travelAdvisory?.speedReadingIntervals || [],
            tollInfo: route.travelAdvisory?.tollInfo || null,
            warnings: Array.isArray(route.warnings) ? route.warnings : [],
            viewport: route.viewport || null,
            optimizedIntermediateWaypointIndex:
              route.optimizedIntermediateWaypointIndex || [],
            steps,
          };
        })
      : [];

    // Sort so the fastest traffic-aware route is always recommended first
    routes.sort((a, b) => a.durationSeconds - b.durationSeconds);

    return res.status(200).json({
      source: 'google_routes_v2',
      computedAt: new Date().toISOString(),
      routes,
    });
  } catch (error) {
    console.error('Route optimization proxy error:', error);
    return res.status(502).json({
      message: 'Failed to reach Google Maps Routes API.',
    });
  }
});

export default router;
