import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';

const API_URL = getApiUrl('notifications');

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

export const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const fetchVapidPublicKey = async () => {
  const res = await apiFetch(`${API_URL}/vapid-public-key`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to load push notification configuration');
};

export const fetchNotifications = async (limit = 30) => {
  const res = await apiFetch(`${API_URL}?limit=${encodeURIComponent(limit)}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to load notifications');
};

export const savePushSubscription = async (subscription) => {
  const res = await apiFetch(`${API_URL}/subscribe`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ subscription }),
  });
  return parseResponse(res, 'Failed to enable browser push notifications');
};

export const removePushSubscription = async (endpoint) => {
  const res = await apiFetch(`${API_URL}/unsubscribe`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ endpoint }),
  });
  return parseResponse(res, 'Failed to disable browser push notifications');
};

export const markNotificationReadApi = async (notificationId) => {
  const res = await apiFetch(`${API_URL}/${notificationId}/read`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to update notification');
};

export const markAllNotificationsReadApi = async () => {
  const res = await apiFetch(`${API_URL}/read-all`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to mark notifications as read');
};

export const sendTestNotificationApi = async (type = 'default') => {
  const res = await apiFetch(`${API_URL}/test`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ type }),
  });
  return parseResponse(res, 'Failed to send test alert');
};

export const fetchNotificationPreferences = async () => {
  const res = await apiFetch(`${API_URL}/preferences`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  return parseResponse(res, 'Failed to load notification preferences');
};

export const updateNotificationPreferencesApi = async (preferences) => {
  const res = await apiFetch(`${API_URL}/preferences`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ preferences }),
  });
  return parseResponse(res, 'Failed to save notification preferences');
};
