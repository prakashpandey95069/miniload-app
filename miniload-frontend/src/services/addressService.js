import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders, getAccessToken } from './sessionStore';

const ADDRESS_API_URL = getApiUrl('addresses');

const authHeaders = () => {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Please sign in to manage saved addresses.');
  }
  return buildAuthHeaders({
    'Content-Type': 'application/json',
  });
};

export const getSavedAddresses = async () => {
  if (!getAccessToken()) return [];

  const res = await apiFetch(ADDRESS_API_URL, {
    method: 'GET',
    headers: authHeaders(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load saved addresses.');
  }
  return Array.isArray(data?.addresses) ? data.addresses : [];
};

export const createSavedAddress = async (payload) => {
  const res = await apiFetch(ADDRESS_API_URL, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to save address.');
  }
  return data.address;
};

export const updateSavedAddress = async (id, payload) => {
  const res = await apiFetch(`${ADDRESS_API_URL}/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to update saved address.');
  }
  return data.address;
};

export const deleteSavedAddress = async (id) => {
  const res = await apiFetch(`${ADDRESS_API_URL}/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to delete saved address.');
  }
  return data;
};
