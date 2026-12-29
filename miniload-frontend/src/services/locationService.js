import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';

const LOCATION_API_URL = getApiUrl('locations');

export const searchLocations = async (query, { limit = 8, signal } = {}) => {
  const cleanQuery = String(query || '').trim();
  if (cleanQuery.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    q: cleanQuery,
    limit: String(limit),
  });

  const res = await apiFetch(`${LOCATION_API_URL}/search?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    throw new Error('Unable to search locations right now.');
  }

  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
};

export const reverseGeocode = async (lat, lng, { signal } = {}) => {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Valid coordinates are required.');
  }

  const params = new URLSearchParams({
    lat: String(latitude),
    lng: String(longitude),
  });

  const res = await apiFetch(`${LOCATION_API_URL}/reverse?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    throw new Error('Unable to identify address for this pin.');
  }

  const data = await res.json();
  return data?.location || null;
};
