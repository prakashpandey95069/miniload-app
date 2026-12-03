import express from 'express';
import { createRateLimiter } from '../middlewares/securityMiddleware.js';
import {
  searchCuratedIndianTowns,
  findTownAnchorByDistrictOrState,
  findNearestCuratedTown,
} from '../data/indianTowns.js';

const router = express.Router();

// Strictly hardcoded external provider origins (no user-supplied URLs — zero SSRF risk)
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
const INDIA_POST_PIN_BASE = 'https://api.postalpincode.in/pincode/';
const INDIA_POST_OFFICE_BASE = 'https://api.postalpincode.in/postoffice/';

const SERVER_USER_AGENT = 'MiniLoadLogisticsApp/2.0 (hyperlocal-india-dispatch)';
const INDIA_BBOX = '68.1,6.5,97.4,37.1';
const UPSTREAM_TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const responseCache = new Map();

const getCached = (key) => {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCached = (key, value) => {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) {
      responseCache.delete(oldestKey);
    }
  }
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
};

const locationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 240,
  keyPrefix: 'locations',
  message: 'Too many location lookups. Please pause briefly and try again.',
});

const fetchJsonSafe = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en-IN,en;q=0.9',
        'User-Agent': SERVER_USER_AGENT,
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const isInsideIndiaBounds = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= 6.0 &&
  lat <= 37.8 &&
  lng >= 67.5 &&
  lng <= 98.0;

const buildDisplayName = (parts) => {
  const seen = new Set();
  const clean = [];
  for (const part of parts) {
    const text = String(part || '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(text);
  }
  return clean.join(', ');
};

const queryPhoton = async (query, limit = 8) => {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
    bbox: INDIA_BBOX,
    lang: 'en',
  });

  const data = await fetchJsonSafe(`${PHOTON_SEARCH_URL}?${params.toString()}`);
  if (!data || !Array.isArray(data.features)) return [];

  const results = [];
  for (const feature of data.features) {
    const coords = feature?.geometry?.coordinates;
    const props = feature?.properties || {};
    if (!Array.isArray(coords) || coords.length < 2) continue;

    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const countryCode = String(props.countrycode || '').toUpperCase();
    if (countryCode && countryCode !== 'IN' && !isInsideIndiaBounds(lat, lng)) {
      continue;
    }

    const name =
      props.name ||
      props.street ||
      props.locality ||
      props.city ||
      props.county ||
      props.district ||
      '';
    if (!name) continue;

    const district = props.county || props.district || '';
    const city = props.city || props.locality || props.town || '';
    const state = props.state || '';
    const pincode = props.postcode || '';

    const displayName = buildDisplayName([
      name,
      props.street && props.street !== name ? props.street : '',
      props.locality && props.locality !== name ? props.locality : '',
      city,
      district,
      state,
      pincode,
      'India',
    ]);

    results.push({
      id: `photon-${props.osm_id || results.length}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
      name,
      displayName,
      city: city || name,
      district,
      state,
      pincode,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      source: 'photon',
    });
  }

  return results;
};

const queryNominatim = async (query, { limit = 8, isPin = false } = {}) => {
  const params = new URLSearchParams({
    format: 'jsonv2',
    countrycodes: 'in',
    addressdetails: '1',
    limit: String(limit),
  });

  if (isPin) {
    params.set('postalcode', query);
  } else {
    params.set('q', query);
  }

  const data = await fetchJsonSafe(`${NOMINATIM_SEARCH_URL}?${params.toString()}`);
  if (!Array.isArray(data)) return [];

  const results = [];
  for (const item of data) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const addr = item.address || {};
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.suburb ||
      addr.county ||
      '';
    const district = addr.state_district || addr.county || '';
    const state = addr.state || '';
    const pincode = addr.postcode || '';
    const name =
      item.name ||
      addr.village ||
      addr.town ||
      addr.suburb ||
      addr.city ||
      String(item.display_name || '').split(',')[0].trim();

    if (!name) continue;

    results.push({
      id: `nom-${item.place_id || results.length}`,
      name,
      displayName: item.display_name || buildDisplayName([name, city, district, state, pincode, 'India']),
      city: city || name,
      district,
      state,
      pincode,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      source: 'nominatim',
    });
  }

  return results;
};

const queryIndiaPost = async (query, { isPin = false } = {}) => {
  const encoded = encodeURIComponent(query);
  const url = isPin
    ? `${INDIA_POST_PIN_BASE}${encoded}`
    : `${INDIA_POST_OFFICE_BASE}${encoded}`;

  const data = await fetchJsonSafe(url);
  if (!Array.isArray(data) || data[0]?.Status !== 'Success') return [];
  const offices = Array.isArray(data[0]?.PostOffice) ? data[0].PostOffice : [];
  return offices.slice(0, 8);
};

const resolvePostOfficesToResults = async (offices, existingGeoCandidates = []) => {
  if (!offices.length) return [];

  // Deduplicate by (Name + District + Pincode)
  const uniqueOffices = [];
  const seen = new Set();
  for (const po of offices) {
    const key = `${po.Name}|${po.District}|${po.Pincode}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueOffices.push(po);
    if (uniqueOffices.length >= 6) break;
  }

  // Pick a primary anchor coordinate from existing geocoder hits or resolve district once
  let sharedAnchor = existingGeoCandidates.find((r) => isInsideIndiaBounds(r.latitude, r.longitude));
  if (!sharedAnchor && uniqueOffices[0]) {
    const first = uniqueOffices[0];
    const localAnchor = findTownAnchorByDistrictOrState(first.District, first.State);
    if (localAnchor) {
      sharedAnchor = localAnchor;
    } else {
      const geo = await queryPhoton(`${first.District || first.Name}, ${first.State || 'India'}`, 2);
      if (geo[0]) sharedAnchor = geo[0];
    }
  }

  const resolved = [];
  for (let i = 0; i < uniqueOffices.length; i += 1) {
    const po = uniqueOffices[i];
    const poDistrict = po.District || '';
    const poState = po.State || '';
    const poPin = po.Pincode || '';

    let anchor = findTownAnchorByDistrictOrState(po.Name, poState)
      || findTownAnchorByDistrictOrState(poDistrict, poState)
      || sharedAnchor;

    if (!anchor && i < 2) {
      const geo = await queryPhoton(`${po.Name}, ${poDistrict}, ${poState}`, 1);
      if (geo[0]) anchor = geo[0];
    }

    if (!anchor) continue;

    const displayName = buildDisplayName([
      po.Name,
      po.Block && po.Block !== 'NA' && po.Block !== po.Name ? po.Block : '',
      poDistrict,
      poState,
      poPin,
      'India',
    ]);

    resolved.push({
      id: `indiapost-${poPin}-${String(po.Name || i).toLowerCase().replace(/\s+/g, '-')}`,
      name: po.Name,
      displayName,
      city: po.Block && po.Block !== 'NA' ? po.Block : poDistrict || po.Name,
      district: poDistrict,
      state: poState,
      pincode: poPin,
      latitude: Number(anchor.latitude.toFixed(6)),
      longitude: Number(anchor.longitude.toFixed(6)),
      source: 'india_post',
    });
  }

  return resolved;
};

const haversineMeters = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const rankAndDedupeResults = (items, rawQuery, limit = 8) => {
  const q = rawQuery.toLowerCase();
  const isPin = /^\d{6}$/.test(q);

  const scored = items.map((item) => {
    let score = 0;
    const nameLower = String(item.name || '').toLowerCase();
    const displayLower = String(item.displayName || '').toLowerCase();
    const pin = String(item.pincode || '');

    if (isPin) {
      if (pin === q) score += 120;
      else if (displayLower.includes(q)) score += 90;
    } else {
      if (nameLower === q) score += 110;
      else if (nameLower.startsWith(q)) score += 85;
      else if (nameLower.includes(q)) score += 60;
      else if (displayLower.includes(q)) score += 40;
    }

    // Slight preference for real OSM/Photon coordinates over district-level approximations
    if (item.source === 'photon') score += 18;
    else if (item.source === 'nominatim') score += 16;
    else if (item.source === 'india_directory') score += 14;
    else if (item.source === 'india_post') score += 10;

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const deduped = [];
  for (const { item } of scored) {
    const isDuplicate = deduped.some((existing) => {
      const sameName =
        existing.name.toLowerCase() === item.name.toLowerCase() &&
        existing.state.toLowerCase() === item.state.toLowerCase();
      if (sameName) return true;

      const dist = haversineMeters(
        existing.latitude,
        existing.longitude,
        item.latitude,
        item.longitude
      );
      if (
        dist < 350 &&
        existing.name.toLowerCase() === item.name.toLowerCase()
      ) {
        return true;
      }
      return false;
    });

    if (!isDuplicate) {
      deduped.push(item);
      if (deduped.length >= limit) break;
    }
  }

  return deduped;
};

// --------------------------------------------------
// GET /api/locations/search?q=<query>&limit=8
// --------------------------------------------------
router.get('/search', locationLimiter, async (req, res) => {
  const rawQuery = String(req.query.q || '').trim().slice(0, 120);
  const limit = Math.min(Math.max(Number(req.query.limit) || 8, 1), 12);

  if (rawQuery.length < 2) {
    return res.status(200).json({ results: [] });
  }

  const cacheKey = `search:${rawQuery.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return res.status(200).json({ results: cached, cached: true });
  }

  try {
    const isPin = /^\d{6}$/.test(rawQuery);
    const localHits = searchCuratedIndianTowns(rawQuery, 6);

    let combined = [...localHits];

    if (isPin) {
      const [postOffices, nomPinHits, photonPinHits] = await Promise.all([
        queryIndiaPost(rawQuery, { isPin: true }),
        queryNominatim(rawQuery, { limit: 6, isPin: true }),
        queryPhoton(`${rawQuery}, India`, 6),
      ]);

      const geoPool = [...nomPinHits, ...photonPinHits, ...localHits];
      const postResults = await resolvePostOfficesToResults(postOffices, geoPool);
      combined = [...postResults, ...nomPinHits, ...photonPinHits, ...localHits];
    } else {
      const [photonHits, nomHits] = await Promise.all([
        queryPhoton(rawQuery, 8),
        queryNominatim(rawQuery, { limit: 6, isPin: false }),
      ]);

      combined = [...photonHits, ...nomHits, ...localHits];

      // For small Indian towns / blocks / villages where OSM returns few hits,
      // also check India Post's 150,000+ post-office directory
      if (combined.length < 4 && rawQuery.length >= 3 && /^[a-zA-Z\s.-]+$/.test(rawQuery)) {
        const postOffices = await queryIndiaPost(rawQuery, { isPin: false });
        if (postOffices.length > 0) {
          const postResults = await resolvePostOfficesToResults(postOffices, combined);
          combined.push(...postResults);
        }
      }
    }

    const results = rankAndDedupeResults(combined, rawQuery, limit);
    setCached(cacheKey, results);

    return res.status(200).json({ results });
  } catch (error) {
    console.error('Location Search Error:', error.message);
    const fallback = searchCuratedIndianTowns(rawQuery, limit);
    return res.status(200).json({ results: fallback });
  }
});

// --------------------------------------------------
// GET /api/locations/reverse?lat=<lat>&lng=<lng>
// --------------------------------------------------
router.get('/reverse', locationLimiter, async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return res.status(400).json({ message: 'Valid lat and lng query parameters are required.' });
  }

  const cacheKey = `rev:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return res.status(200).json({ location: cached, cached: true });
  }

  try {
    // 1. Try Nominatim reverse geocode
    const nomParams = new URLSearchParams({
      format: 'jsonv2',
      lat: String(lat),
      lon: String(lng),
      zoom: '18',
      addressdetails: '1',
    });
    const nomData = await fetchJsonSafe(`${NOMINATIM_REVERSE_URL}?${nomParams.toString()}`);

    if (nomData && nomData.display_name) {
      const addr = nomData.address || {};
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.suburb ||
        addr.county ||
        '';
      const district = addr.state_district || addr.county || '';
      const state = addr.state || '';
      const pincode = addr.postcode || '';
      const name =
        nomData.name ||
        addr.road ||
        addr.neighbourhood ||
        addr.suburb ||
        addr.village ||
        addr.town ||
        city ||
        String(nomData.display_name).split(',')[0].trim();

      const location = {
        name,
        displayName: nomData.display_name,
        city: city || name,
        district,
        state,
        pincode,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        source: 'nominatim',
      };
      setCached(cacheKey, location);
      return res.status(200).json({ location });
    }

    // 2. Fallback to Photon reverse geocode
    const photonParams = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
    });
    const photonData = await fetchJsonSafe(`${PHOTON_REVERSE_URL}?${photonParams.toString()}`);
    const feature = photonData?.features?.[0];
    if (feature?.properties) {
      const props = feature.properties;
      const name = props.name || props.street || props.locality || props.city || 'Pinned Location';
      const city = props.city || props.locality || '';
      const district = props.county || props.district || '';
      const state = props.state || '';
      const pincode = props.postcode || '';
      const location = {
        name,
        displayName: buildDisplayName([name, props.street !== name ? props.street : '', city, district, state, pincode, 'India']),
        city: city || name,
        district,
        state,
        pincode,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        source: 'photon',
      };
      setCached(cacheKey, location);
      return res.status(200).json({ location });
    }

    // 3. Always-available nearest curated Indian town fallback
    const nearest = findNearestCuratedTown(lat, lng);
    const location = nearest
      ? {
          name: `Near ${nearest.name}`,
          displayName: `Near ${nearest.name}, ${nearest.district}, ${nearest.state} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          city: nearest.name,
          district: nearest.district,
          state: nearest.state,
          pincode: nearest.pincode,
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          source: 'india_directory',
        }
      : {
          name: 'Pinned Location',
          displayName: `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          city: '',
          district: '',
          state: '',
          pincode: '',
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          source: 'coordinates',
        };

    setCached(cacheKey, location);
    return res.status(200).json({ location });
  } catch (error) {
    console.error('Reverse Geocode Error:', error.message);
    return res.status(200).json({
      location: {
        name: 'Pinned Location',
        displayName: `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        city: '',
        district: '',
        state: '',
        pincode: '',
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        source: 'coordinates',
      },
    });
  }
});

export default router;
