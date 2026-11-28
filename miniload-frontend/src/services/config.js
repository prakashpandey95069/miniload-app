const isLocalhostUrl = (url) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);

export const getApiUrl = (resource) => {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (configured && !isLocalhostUrl(configured)) {
    return `${configured}/${resource}`;
  }
  return `/api/${resource}`;
};

export const getSocketUrl = () => {
  const configured = (import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/+$/, '');
  if (configured && !isLocalhostUrl(configured)) {
    return configured;
  }
  return window.location.origin;
};
