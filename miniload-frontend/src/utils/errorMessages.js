const NETWORK_ERROR_PATTERNS = [
  /failed to fetch/i,
  /networkerror/i,
  /load failed/i,
  /network request failed/i,
  /err_internet_disconnected/i,
  /err_network/i,
  /err_connection_refused/i,
];

const JSON_ERROR_PATTERNS = [
  /unexpected token/i,
  /unexpected end of json/i,
  /json\.parse/i,
  /is not valid json/i,
];

export const isRawNetworkError = (err) => {
  if (!err) return false;
  const msg = typeof err === 'string' ? err : String(err.message || '');
  return NETWORK_ERROR_PATTERNS.some((pattern) => pattern.test(msg));
};

export const getFriendlyErrorMessage = (
  err,
  fallback = 'Something went wrong. Please try again.'
) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'No internet connection. Please check your Wi-Fi or mobile data and try again.';
  }

  const rawMsg =
    typeof err === 'string'
      ? err.trim()
      : typeof err?.message === 'string'
      ? err.message.trim()
      : '';

  if (err?.name === 'TimeoutError' || /timed?\s*out/i.test(rawMsg)) {
    return 'Request timed out. Your connection seems slow — please try again.';
  }

  if (isRawNetworkError(err)) {
    return 'Server is temporarily unreachable. Please check your connection or try again in a moment.';
  }

  if (JSON_ERROR_PATTERNS.some((pattern) => pattern.test(rawMsg))) {
    return 'Server returned an unexpected response. Please try again in a moment.';
  }

  if (err?.status === 502 || err?.status === 504) {
    return 'Server gateway error. Please wait a moment and try again.';
  }

  if (err?.status === 503 && !rawMsg) {
    return 'Service is temporarily unavailable. Please try again shortly.';
  }

  if (err?.status >= 500 && !rawMsg) {
    return 'Server error. Something went wrong on our end — please try again.';
  }

  return rawMsg || fallback;
};

export const getFriendlyStatusMessage = (status, fallback) => {
  if (status === 401) return fallback || 'Your session has expired. Please sign in again.';
  if (status === 403) return fallback || 'You do not have permission to perform this action.';
  if (status === 404) return fallback || 'The requested item was not found.';
  if (status === 429) return fallback || 'Too many requests. Please wait a moment and try again.';
  if (status === 502 || status === 504) {
    return 'Server is restarting or temporarily unreachable. Please try again in a moment.';
  }
  if (status === 503) {
    return fallback || 'Service is temporarily unavailable. Please try again shortly.';
  }
  if (status >= 500) {
    return fallback || 'Server error. Something went wrong on our end — please try again.';
  }
  return fallback || 'Request could not be completed. Please try again.';
};

export const apiFetch = async (...args) => {
  try {
    return await fetch(...args);
  } catch (err) {
    // Preserve intentional AbortController cancellations (e.g., autocomplete typing)
    if (err?.name === 'AbortError') {
      throw err;
    }
    if (
      isRawNetworkError(err) ||
      err?.name === 'TimeoutError' ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      const friendlyError = new Error(getFriendlyErrorMessage(err));
      friendlyError.name = err?.name || 'NetworkError';
      friendlyError.isNetworkError = true;
      friendlyError.cause = err;
      throw friendlyError;
    }
    throw err;
  }
};
