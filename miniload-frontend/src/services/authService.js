import { getApiUrl } from './config';

const API_BASE_URL = getApiUrl('auth');

export const registerUser = async (userData) => {
  const res = await fetch(`${API_BASE_URL}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Registration failed');
  }

  return data;
};

export const loginUser = async ({ identifier, email, password, rememberMe = true }) => {
  const loginIdentifier = (identifier ?? email ?? '').trim();
  const res = await fetch(`${API_BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: loginIdentifier,
      email: loginIdentifier.includes('@') ? loginIdentifier : undefined,
      password,
      rememberMe: Boolean(rememberMe),
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    const err = new Error(data.message || 'Login failed');
    err.status = res.status;
    if (data.retryAfterSeconds) {
      err.retryAfterSeconds = Number(data.retryAfterSeconds);
    }
    throw err;
  }

  return data;
};

export const changePassword = async ({ currentPassword, newPassword }) => {
  const token = localStorage.getItem('miniload_token');
  if (!token) {
    throw new Error('You must be logged in to change your password.');
  }

  const res = await fetch(`${API_BASE_URL}/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Failed to update password');
  }

  return data;
};

export const fetchCurrentUser = async () => {
  const token = localStorage.getItem('miniload_token');
  if (!token) {
    throw new Error('Not authenticated');
  }

  const res = await fetch(`${API_BASE_URL}/me`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Failed to refresh profile');
  }

  return data;
};