import { apiFetch } from '../utils/errorMessages';
/* global __GOOGLE_MAPS_API_KEY__ */
import { getApiUrl } from './config';
import { buildAuthHeaders, getAccessToken } from './sessionStore';

const OSRM_URL =
  'https://router.project-osrm.org/route/v1/driving';

const ROUTES_API_URL = getApiUrl('routes');

const isValidPoint = (point) => {
  if (!point) return false;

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

export const getRoute = async ({
  start,
  end,
  alternatives = true,
}) => {
  if (
    !isValidPoint(start) ||
    !isValidPoint(end)
  ) {
    throw new Error(
      'Valid start and destination coordinates are required.'
    );
  }

  const coordinates =
    `${Number(start.lng)},${Number(start.lat)};` +
    `${Number(end.lng)},${Number(end.lat)}`;

  const params = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'true',
    alternatives: String(alternatives),
  });

  const url =
    `${OSRM_URL}/${coordinates}?${params.toString()}`;

  const response = await apiFetch(url);

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      'Invalid response from routing service.'
    );
  }

  if (
    !response.ok ||
    data.code !== 'Ok' ||
    !Array.isArray(data.routes) ||
    data.routes.length === 0
  ) {
    throw new Error(
      data?.message ||
        'Unable to calculate route.'
    );
  }

  return data.routes.map((route) => ({
    distance:
      Number(route.distance) || 0,

    duration:
      Number(route.duration) || 0,

    geometry:
      route.geometry?.coordinates?.map(
        ([lng, lat]) => [lat, lng]
      ) || [],

    steps:
      route.legs?.flatMap(
        (leg) => leg.steps || []
      ) || [],
  }));
};

export const getBestRoute = async (options) => {
  const routes = await getRoute(options);

  if (!routes.length) {
    return null;
  }

  return routes[0];
};

// --------------------------------------------------
// GOOGLE MAPS PLATFORM CONFIG & SERVER ROUTES PROXY
// --------------------------------------------------

let cachedMapsConfigPromise = null;

const getBuildTimeMapsKey = () => {
  const viteKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (viteKey) return viteKey;
  if (typeof __GOOGLE_MAPS_API_KEY__ === 'string' && __GOOGLE_MAPS_API_KEY__.trim()) {
    return __GOOGLE_MAPS_API_KEY__.trim();
  }
  return '';
};

export const getMapsConfig = async () => {
  const buildKey = getBuildTimeMapsKey();

  if (cachedMapsConfigPromise) {
    return cachedMapsConfigPromise;
  }

  cachedMapsConfigPromise = (async () => {
    const token = getAccessToken();
    try {
      const res = await apiFetch(`${ROUTES_API_URL}/config`, {
        credentials: 'include',
        headers: token ? buildAuthHeaders() : { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.mapsApiKey) {
          return {
            enabled: true,
            mapsApiKey: String(data.mapsApiKey).trim(),
          };
        }
      }
    } catch {
      // Fall back to build-time key if config endpoint is unreachable.
    }

    return {
      enabled: Boolean(buildKey),
      mapsApiKey: buildKey,
    };
  })().catch(() => ({
    enabled: Boolean(buildKey),
    mapsApiKey: buildKey,
  }));

  const result = await cachedMapsConfigPromise;
  if (!result.mapsApiKey) {
    cachedMapsConfigPromise = null;
  }
  return result;
};

export const optimizeRouteViaServer = async ({
  origin,
  destination,
  intermediates = [],
  avoidTolls = false,
  avoidHighways = false,
  computeAlternativeRoutes = true,
}) => {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Authentication required for route optimization.');
  }

  const res = await apiFetch(`${ROUTES_API_URL}/optimize`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify({
      origin,
      destination,
      intermediates,
      avoidTolls: Boolean(avoidTolls),
      avoidHighways: Boolean(avoidHighways),
      computeAlternativeRoutes:
        Boolean(computeAlternativeRoutes) && intermediates.length === 0,
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (data?.quotaExceeded) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    throw new Error(
      data?.message || 'Google Maps API daily quota exceeded.'
    );
  }

  if (res.status === 429) {
    throw new Error(
      data?.message || 'Too many requests. Please slow down and try again shortly.'
    );
  }

  if (!res.ok) {
    throw new Error(
      data?.message || 'Unable to compute traffic-aware route.'
    );
  }

  return data;
};

export const buildGoogleMapsDirectionsUrl = ({
  origin = null,
  destination,
  waypoints = [],
  avoidTolls = false,
  avoidHighways = false,
}) => {
  if (!isValidPoint(destination)) {
    return '#';
  }

  const params = new URLSearchParams({
    api: '1',
    destination: `${Number(destination.lat)},${Number(destination.lng)}`,
    travelmode: 'driving',
  });

  if (isValidPoint(origin)) {
    params.set('origin', `${Number(origin.lat)},${Number(origin.lng)}`);
  }

  const validWaypoints = (waypoints || []).filter(isValidPoint);
  if (validWaypoints.length > 0) {
    params.set(
      'waypoints',
      validWaypoints
        .map((pt) => `${Number(pt.lat)},${Number(pt.lng)}`)
        .join('|')
    );
  }

  const avoid = [];
  if (avoidTolls) avoid.push('tolls');
  if (avoidHighways) avoid.push('highways');
  if (avoid.length > 0) {
    params.set('dir_action', 'navigate');
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

export const formatDistance = (meters) => {
  const value = Number(meters);

  if (
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return '0 m';
  }

  if (value < 1000) {
    return `${Math.round(value)} m`;
  }

  return `${(
    value / 1000
  ).toFixed(1)} km`;
};

export const formatDuration = (seconds) => {
  const value = Number(seconds);

  if (
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return '0 min';
  }

  const minutes =
    Math.ceil(value / 60);

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours =
    Math.floor(minutes / 60);

  const remaining =
    minutes % 60;

  if (remaining === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${remaining} min`;
};

export const getArrivalTime = (seconds) => {
  const value = Number(seconds);

  if (
    !Number.isFinite(value) ||
    value < 0
  ) {
    return '--';
  }

  const arrival = new Date(
    Date.now() +
      value * 1000
  );

  return arrival.toLocaleTimeString(
    'en-IN',
    {
      hour: '2-digit',
      minute: '2-digit',
    }
  );
};