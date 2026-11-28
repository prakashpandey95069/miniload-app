// In-memory access token store (avoids persisting bearer tokens in localStorage/sessionStorage).
// Page reloads restore the session via the HttpOnly cookie through GET /api/auth/session.

let inMemoryAccessToken = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken =
    typeof token === 'string' && token.trim() ? token.trim() : null;
  // Remove any legacy localStorage token left from earlier sessions
  try {
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
  } catch {
    // Ignore storage access errors
  }
};

export const getAccessToken = () => inMemoryAccessToken;

export const clearAccessToken = () => {
  inMemoryAccessToken = null;
  try {
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
  } catch {
    // Ignore storage access errors
  }
};

export const consumeLegacyTokenOnce = () => {
  try {
    const legacy = localStorage.getItem('miniload_token');
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
    return legacy && legacy.trim() ? legacy.trim() : null;
  } catch {
    return null;
  }
};

export const buildAuthHeaders = (extra = {}) => {
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
    ...extra,
  };
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return headers;
};
