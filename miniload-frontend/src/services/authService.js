import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders, setAccessToken } from './sessionStore';

const API_BASE_URL = getApiUrl('auth');

const parseJsonSafe = async (res) => {
  try {
    return await res.json();
  } catch {
    return {};
  }
};

export const registerUser = async (userData) => {
  const res = await apiFetch(`${API_BASE_URL}/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Registration failed');
  }
  return data;
};

export const getAdminRegisterStatus = async () => {
  const res = await apiFetch(`${API_BASE_URL}/admin/register-status`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Unable to check admin registration status');
  }
  return {
    enabled: Boolean(data.enabled),
    emailRestricted: Boolean(data.emailRestricted),
  };
};

export const registerAdmin = async ({ name, email, phone, password, adminSecret }) => {
  const res = await apiFetch(`${API_BASE_URL}/admin/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, phone, password, adminSecret }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const err = new Error(data.message || 'Admin registration failed');
    err.status = res.status;
    if (data.retryAfterSeconds) {
      err.retryAfterSeconds = Number(data.retryAfterSeconds);
    }
    throw err;
  }
  return data;
};

export const loginUser = async ({ identifier, email, password, rememberMe = true }) => {
  const loginIdentifier = (identifier ?? email ?? '').trim();
  const res = await apiFetch(`${API_BASE_URL}/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: loginIdentifier,
      email: loginIdentifier.includes('@') ? loginIdentifier : undefined,
      password,
      rememberMe: Boolean(rememberMe),
    }),
  });

  const data = await parseJsonSafe(res);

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

export const restoreSession = async (fallbackBearerToken = null) => {
  const headers = buildAuthHeaders();
  if (fallbackBearerToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${fallbackBearerToken}`;
  }

  try {
    const res = await apiFetch(`${API_BASE_URL}/session`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers,
    });

    if (res.status === 401 || res.status === 403) {
      return { status: 'unauthorized' };
    }

    if (!res.ok) {
      return { status: 'error' };
    }

    const data = await parseJsonSafe(res);
    if (data?.user && data?.token) {
      return { status: 'ok', user: data.user, token: data.token };
    }
    return { status: 'unauthorized' };
  } catch {
    return { status: 'error' };
  }
};

export const logoutSession = async () => {
  await apiFetch(`${API_BASE_URL}/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
  });
};

export const logoutAllSessions = async () => {
  const res = await apiFetch(`${API_BASE_URL}/logout-all`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Unable to sign out all devices.');
  }
  return data;
};

export const changePassword = async ({ currentPassword, newPassword }) => {
  const res = await apiFetch(`${API_BASE_URL}/change-password`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ currentPassword, newPassword }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Failed to update password.');
  }

  if (data.token) {
    setAccessToken(data.token);
  }
  return data;
};

export const requestPasswordReset = async ({ identifier }) => {
  const res = await apiFetch(`${API_BASE_URL}/forgot-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: String(identifier || '').trim() }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const err = new Error(data.message || 'Unable to send reset code.');
    if (data.retryAfterSeconds) {
      err.retryAfterSeconds = Number(data.retryAfterSeconds);
    }
    throw err;
  }
  return data;
};

export const resetPassword = async ({
  identifier,
  resetMethod = 'otp',
  code,
  newPassword,
}) => {
  const res = await apiFetch(`${API_BASE_URL}/reset-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: String(identifier || '').trim(),
      resetMethod,
      code: String(code || '').trim(),
      newPassword,
    }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const err = new Error(data.message || 'Unable to reset password.');
    if (data.retryAfterSeconds) {
      err.retryAfterSeconds = Number(data.retryAfterSeconds);
    }
    throw err;
  }
  return data;
};

export const getRecoveryCodesSummary = async () => {
  const res = await apiFetch(`${API_BASE_URL}/recovery-codes`, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Unable to load recovery codes status.');
  }
  return data;
};

export const regenerateRecoveryCodes = async ({ currentPassword }) => {
  const res = await apiFetch(`${API_BASE_URL}/recovery-codes/regenerate`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ currentPassword }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Unable to generate recovery codes.');
  }
  return data;
};

export const getMyProfile = async () => {
  const res = await apiFetch(`${API_BASE_URL}/me`, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data.message || 'Failed to fetch user profile');
  }
  return data;
};

export const fetchCurrentUser = getMyProfile;