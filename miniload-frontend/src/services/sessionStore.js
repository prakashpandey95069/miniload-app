// Session token store supporting HttpOnly cookies with iframe/mobile reload fallback.
// When third-party cookies are blocked in embedded preview iframes or mobile webviews,
// the persisted bearer token restores the session seamlessly across page reloads.

const STORAGE_TOKEN_KEY = 'miniload_session_token';
const STORAGE_USER_KEY = 'miniload_session_user';
const LEGACY_TOKEN_KEY = 'miniload_token';
const LEGACY_USER_KEY = 'miniload_user';

const readInitialToken = () => {
  try {
    return (
      sessionStorage.getItem(STORAGE_TOKEN_KEY) ||
      localStorage.getItem(STORAGE_TOKEN_KEY) ||
      localStorage.getItem(LEGACY_TOKEN_KEY) ||
      null
    );
  } catch {
    return null;
  }
};

let inMemoryAccessToken = readInitialToken();

export const setAccessToken = (token) => {
  const clean =
    typeof token === 'string' && token.trim() ? token.trim() : null;
  inMemoryAccessToken = clean;

  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
    if (clean) {
      sessionStorage.setItem(STORAGE_TOKEN_KEY, clean);
      localStorage.setItem(STORAGE_TOKEN_KEY, clean);
    } else {
      sessionStorage.removeItem(STORAGE_TOKEN_KEY);
      localStorage.removeItem(STORAGE_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers
  }
};

export const getAccessToken = () => {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  inMemoryAccessToken = readInitialToken();
  return inMemoryAccessToken;
};

export const setCachedSessionUser = (user) => {
  try {
    if (user && typeof user === 'object') {
      const serialized = JSON.stringify(user);
      sessionStorage.setItem(STORAGE_USER_KEY, serialized);
      localStorage.setItem(STORAGE_USER_KEY, serialized);
    } else {
      sessionStorage.removeItem(STORAGE_USER_KEY);
      localStorage.removeItem(STORAGE_USER_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
};

export const getCachedSessionUser = () => {
  try {
    const raw =
      sessionStorage.getItem(STORAGE_USER_KEY) ||
      localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export const clearAccessToken = () => {
  inMemoryAccessToken = null;
  try {
    sessionStorage.removeItem(STORAGE_TOKEN_KEY);
    sessionStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    // Ignore storage access errors
  }
};

export const consumeLegacyTokenOnce = () => {
  return getAccessToken();
};

export const buildAuthHeaders = (extra = {}) => {
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
    ...extra,
  };
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};
