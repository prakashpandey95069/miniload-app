import { getApiUrl } from './config';

const API_URL = getApiUrl('referrals');

const getAuthHeaders = () => {
  const token = localStorage.getItem('miniload_token');
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

const parseResponse = async (res, fallbackMessage) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || fallbackMessage);
  }
  return data;
};

export const fetchMyReferrals = async () => {
  const res = await fetch(`${API_URL}/me`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to load referral rewards');
};

export const applyReferralCode = async (referralCode) => {
  const res = await fetch(`${API_URL}/apply`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ referralCode }),
  });
  return parseResponse(res, 'Failed to apply referral code');
};
