const OSRM_URL =
  'https://router.project-osrm.org/route/v1/driving';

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

  const response = await fetch(url);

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