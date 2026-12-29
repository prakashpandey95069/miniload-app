import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';

const API_BASE_URL = getApiUrl('ratings');

const authHeaders = () =>
  buildAuthHeaders({
    'Content-Type': 'application/json',
  });

export const submitRating = async (bookingId, rating, comment) => {
  const res = await apiFetch(`${API_BASE_URL}/${bookingId}`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ rating, comment }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to submit rating');
  return data;
};

export const getRatingForBooking = async (bookingId) => {
  const res = await apiFetch(`${API_BASE_URL}/${bookingId}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch rating');
  return data;
};

export const getMyDriverRating = async () => {
  const res = await apiFetch(`${API_BASE_URL}/driver/me`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch rating summary');
  return data;
};