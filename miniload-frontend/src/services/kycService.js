import { getApiUrl } from './config';

const API_BASE_URL = getApiUrl('kyc');

const authHeaders = () => {
  const token = localStorage.getItem('miniload_token');
  if (!token) {
    throw new Error('You must be logged in to access KYC.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

export const getMyKycStatus = async () => {
  const res = await fetch(`${API_BASE_URL}/me`, {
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
  const res = await fetch(`${API_BASE_URL}/submit`, {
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
