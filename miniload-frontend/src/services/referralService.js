import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';

const API_URL = getApiUrl('referrals');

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

export const fetchMyReferrals = async () => {
  const res = await apiFetch(`${API_URL}/me`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to load referral rewards');
};

export const applyReferralCode = async (referralCode) => {
  const res = await apiFetch(`${API_URL}/apply`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ referralCode }),
  });
  return parseResponse(res, 'Failed to apply referral code');
};
