import { calculateDistanceKm } from '../utils/vehicleMatching.js';

/**
 * Scalable Hyperlocal Mapping Architecture — Geohash Spatial Grid Index
 * Encodes (lat, lng) into Base-32 Geohash cells so nearby driver lookups
 * operate in O(1) cell hash lookups (center + 8 adjacent cells) instead of O(N) full scans.
 */

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export const encodeGeohash = (latitude, longitude, precision = 5) => {
  const lat = Math.max(-90, Math.min(90, Number(latitude)));
  const lng = Math.max(-180, Math.min(180, Number(longitude)));
  const prec = Math.max(3, Math.min(8, Number(precision) || 5));

  let latMin = -90.0;
  let latMax = 90.0;
  let lngMin = -180.0;
  let lngMax = 180.0;

  let isEvenBit = true;
  let bit = 0;
  let ch = 0;
  let hash = '';

  while (hash.length < prec) {
    if (isEvenBit) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        ch |= 1 << (4 - bit);
        lngMin = mid;
      } else {
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch |= 1 << (4 - bit);
        latMin = mid;
      } else {
        latMax = mid;
      }
    }

    isEvenBit = !isEvenBit;
    if (bit < 4) {
      bit += 1;
    } else {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return hash;
};

export const decodeGeohashBounds = (geohash) => {
  let latMin = -90.0;
  let latMax = 90.0;
  let lngMin = -180.0;
  let lngMax = 180.0;
  let isEvenBit = true;

  for (const char of String(geohash || '').toLowerCase()) {
    const idx = BASE32.indexOf(char);
    if (idx === -1) continue;
    for (let mask = 16; mask >= 1; mask >>= 1) {
      if (isEvenBit) {
        const mid = (lngMin + lngMax) / 2;
        if (idx & mask) lngMin = mid;
        else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (idx & mask) latMin = mid;
        else latMax = mid;
      }
      isEvenBit = !isEvenBit;
    }
  }

  return {
    latMin,
    latMax,
    lngMin,
    lngMax,
    latCenter: (latMin + latMax) / 2,
    lngCenter: (lngMin + lngMax) / 2,
    latDelta: latMax - latMin,
    lngDelta: lngMax - lngMin,
  };
};

export const getGeohashWithNeighbors = (lat, lng, precision = 5) => {
  const center = encodeGeohash(lat, lng, precision);
  const b = decodeGeohashBounds(center);
  const offsets = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],  [0, 0],  [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];
  const cells = new Set();
  for (const [dLat, dLng] of offsets) {
    const nLat = Math.max(-89.999, Math.min(89.999, b.latCenter + dLat * b.latDelta));
    const nLng = Math.max(-179.999, Math.min(179.999, b.lngCenter + dLng * b.lngDelta));
    cells.add(encodeGeohash(nLat, nLng, precision));
  }
  return { center, cells: [...cells] };
};

// Spatial grid index of active fleet nodes across major Indian logistics hubs
const FLEET_SEED = [
  { id: 'DRV-DEL-01', callsign: 'Tata Ace · Rohini Hub', city: 'New Delhi', vehicleType: 'tata_ace', lat: 28.6315, lng: 77.2167, status: 'available' },
  { id: 'DRV-DEL-02', callsign: 'E-Rickshaw · Karol Bagh', city: 'New Delhi', vehicleType: 'e_rickshaw', lat: 28.6519, lng: 77.1909, status: 'available' },
  { id: 'DRV-DEL-03', callsign: 'Pickup 8ft · Okhla Phase 2', city: 'New Delhi', vehicleType: 'pickup_8ft', lat: 28.5458, lng: 77.2732, status: 'available' },
  { id: 'DRV-DEL-04', callsign: 'Tata Ace · Noida Sec-62', city: 'Noida', vehicleType: 'tata_ace', lat: 28.6279, lng: 77.3649, status: 'available' },
  { id: 'DRV-MUM-01', callsign: 'Tata Ace · Andheri East', city: 'Mumbai', vehicleType: 'tata_ace', lat: 19.1136, lng: 72.8697, status: 'available' },
  { id: 'DRV-MUM-02', callsign: 'Pickup 8ft · Bhiwandi Hub', city: 'Mumbai', vehicleType: 'pickup_8ft', lat: 19.2813, lng: 73.0483, status: 'available' },
  { id: 'DRV-MUM-03', callsign: 'E-Rickshaw · Dadar Market', city: 'Mumbai', vehicleType: 'e_rickshaw', lat: 19.0178, lng: 72.8478, status: 'available' },
  { id: 'DRV-BLR-01', callsign: 'Tata Ace · Koramangala', city: 'Bengaluru', vehicleType: 'tata_ace', lat: 12.9352, lng: 77.6245, status: 'available' },
  { id: 'DRV-BLR-02', callsign: 'Pickup 8ft · Peenya Ind.', city: 'Bengaluru', vehicleType: 'pickup_8ft', lat: 13.0285, lng: 77.5197, status: 'available' },
  { id: 'DRV-BLR-03', callsign: 'E-Rickshaw · Whitefield', city: 'Bengaluru', vehicleType: 'e_rickshaw', lat: 12.9698, lng: 77.7499, status: 'available' },
  { id: 'DRV-LKO-01', callsign: 'Tata Ace · Hazratganj', city: 'Lucknow', vehicleType: 'tata_ace', lat: 26.8467, lng: 80.9462, status: 'available' },
  { id: 'DRV-LKO-02', callsign: 'E-Rickshaw · Gomti Nagar', city: 'Lucknow', vehicleType: 'e_rickshaw', lat: 26.8505, lng: 81.0052, status: 'available' },
  { id: 'DRV-JAI-01', callsign: 'Pickup 8ft · Sitapura Hub', city: 'Jaipur', vehicleType: 'pickup_8ft', lat: 26.7863, lng: 75.8398, status: 'available' },
  { id: 'DRV-PAT-01', callsign: 'Tata Ace · Boring Road', city: 'Patna', vehicleType: 'tata_ace', lat: 25.6127, lng: 85.1185, status: 'available' },
  { id: 'DRV-HYD-01', callsign: 'Tata Ace · Madhapur Hub', city: 'Hyderabad', vehicleType: 'tata_ace', lat: 17.4483, lng: 78.3915, status: 'available' },
  { id: 'DRV-PUN-01', callsign: 'Pickup 8ft · Chakan MIDC', city: 'Pune', vehicleType: 'pickup_8ft', lat: 18.7606, lng: 73.8636, status: 'available' },
];

// Build O(1) Geohash spatial index at precision 4 (~39km) and 5 (~4.9km)
const buildSpatialBuckets = (precision) => {
  const map = new Map();
  for (const d of FLEET_SEED) {
    const hash = encodeGeohash(d.lat, d.lng, precision);
    if (!map.has(hash)) map.set(hash, []);
    map.get(hash).push({ ...d, geohash: hash });
  }
  return map;
};

const bucketsP4 = buildSpatialBuckets(4);
const bucketsP5 = buildSpatialBuckets(5);

export const findNearbyDriversByGeohash = ({ lat, lng, precision = 4, radiusKm = 25 } = {}) => {
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  const safePrec = precision === 5 ? 5 : 4;
  const safeRadius = Math.max(2, Math.min(100, Number(radiusKm) || 25));

  if (!Number.isFinite(safeLat) || !Number.isFinite(safeLng) || safeLat < -90 || safeLat > 90 || safeLng < -180 || safeLng > 180) {
    throw new Error('Valid latitude (-90..90) and longitude (-180..180) are required.');
  }

  const start = performance.now();
  const { center, cells } = getGeohashWithNeighbors(safeLat, safeLng, safePrec);
  const index = safePrec === 5 ? bucketsP5 : bucketsP4;

  const candidates = [];
  for (const cell of cells) {
    const list = index.get(cell);
    if (list) candidates.push(...list);
  }

  const matches = candidates
    .map((d) => ({
      ...d,
      distanceKm: calculateDistanceKm(safeLat, safeLng, d.lat, d.lng),
    }))
    .filter((d) => d.distanceKm !== null && d.distanceKm <= safeRadius)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const durationMs = Number((performance.now() - start).toFixed(3));

  return {
    query: { lat: safeLat, lng: safeLng, precision: safePrec, radiusKm: safeRadius },
    centerGeohash: center,
    cellsScanned: cells,
    cellResolution: safePrec === 5 ? '~4.9km × 4.9km' : '~39km × 19.5km',
    candidatesEvaluated: candidates.length,
    totalFleetIndexed: FLEET_SEED.length,
    fullScanAvoidedPct: Number(
      (((FLEET_SEED.length - candidates.length) / Math.max(1, FLEET_SEED.length)) * 100).toFixed(1)
    ),
    lookupDurationMs: durationMs,
    matches,
  };
};

export const getGeoIndexStats = () => ({
  totalIndexedFleet: FLEET_SEED.length,
  precision4Cells: bucketsP4.size,
  precision5Cells: bucketsP5.size,
  algorithm: 'Base-32 Geohash + 8-Neighbor Ring',
});
