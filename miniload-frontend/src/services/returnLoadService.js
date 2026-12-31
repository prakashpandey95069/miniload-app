import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';

const API_URL = getApiUrl('return-loads');

const getAuthHeaders = () =>
  buildAuthHeaders({
    'Content-Type': 'application/json',
  });

const parseResponse = async (res, fallbackMessage) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || fallbackMessage);
  }
  return data;
};

export const browseReturnTrucks = async ({
  origin = '',
  destination = '',
  vehicleType = '',
  urgent = false,
} = {}) => {
  const params = new URLSearchParams();
  if (origin.trim()) params.set('origin', origin.trim());
  if (destination.trim()) params.set('destination', destination.trim());
  if (vehicleType) params.set('vehicleType', vehicleType);
  if (urgent) params.set('urgent', 'true');

  const query = params.toString();
  const res = await apiFetch(`${API_URL}${query ? `?${query}` : ''}`, {
    method: 'GET',
  });
  return parseResponse(res, 'Could not load return trucks');
};

export const fetchMyReturnActivity = async () => {
  const res = await apiFetch(`${API_URL}/my`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Could not load your return-load deals');
};

export const postReturnTruck = async (payload) => {
  const res = await apiFetch(`${API_URL}/trucks`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseResponse(res, 'Could not publish return truck');
};

export const closeReturnTruck = async (truckId) => {
  const res = await apiFetch(`${API_URL}/trucks/${truckId}/close`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Could not close truck listing');
};

export const submitReturnOffer = async (truckId, payload) => {
  const res = await apiFetch(`${API_URL}/trucks/${truckId}/offers`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseResponse(res, 'Could not send discount offer');
};

export const respondReturnOffer = async (offerId, payload) => {
  const res = await apiFetch(`${API_URL}/offers/${offerId}/respond`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseResponse(res, 'Could not update offer');
};
