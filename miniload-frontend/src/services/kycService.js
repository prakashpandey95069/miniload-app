import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders, getAccessToken } from './sessionStore';

const API_BASE_URL = getApiUrl('kyc');

const authHeaders = () => {
  const token = getAccessToken();
  if (!token) {
    throw new Error('You must be logged in to access KYC.');
  }

  return buildAuthHeaders({
    'Content-Type': 'application/json',
  });
};

export const getMyKycStatus = async () => {
  const res = await apiFetch(`${API_BASE_URL}/me`, {
    method: 'GET',
    headers: authHeaders(),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load KYC status');
  }

  return data;
};

export const submitDriverKyc = async (payload) => {
  const res = await apiFetch(`${API_BASE_URL}/submit`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to submit KYC details');
  }

  return data;
};
