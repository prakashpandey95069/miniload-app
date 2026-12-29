import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';
import { getFriendlyStatusMessage, apiFetch } from '../utils/errorMessages';

const API_BASE_URL = getApiUrl('admin');

const authHeaders = () =>
  buildAuthHeaders({
    'Content-Type': 'application/json',
  });

const parseAdminResponse = async (res, fallback) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(getFriendlyStatusMessage(res.status, data?.message || fallback));
    err.status = res.status;
    throw err;
  }
  return data;
};

export const getAdminStats = async () => {
  const res = await apiFetch(`${API_BASE_URL}/stats`, { headers: authHeaders() });
  return parseAdminResponse(res, 'Unable to load dashboard stats.');
};

export const getAdminBookings = async (limit = 100) => {
  const res = await apiFetch(`${API_BASE_URL}/bookings?limit=${limit}`, {
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to load bookings.');
};

export const getPendingDrivers = async () => {
  const res = await apiFetch(`${API_BASE_URL}/drivers/pending`, {
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to load pending driver verifications.');
};

export const getAdminDrivers = async () => {
  const res = await apiFetch(`${API_BASE_URL}/drivers`, {
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to load drivers directory.');
};

export const getAdminCustomers = async () => {
  const res = await apiFetch(`${API_BASE_URL}/customers`, {
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to load customers directory.');
};

export const approveDriver = async (id) => {
  const res = await apiFetch(`${API_BASE_URL}/drivers/${id}/approve`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to approve driver.');
};

export const rejectDriver = async (id, reviewNotes = '') => {
  const res = await apiFetch(`${API_BASE_URL}/drivers/${id}/reject`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ reviewNotes }),
  });
  return parseAdminResponse(res, 'Unable to reject driver.');
};

export const assignDriverToBookingAdmin = async (bookingId, driverId) => {
  const res = await apiFetch(`${API_BASE_URL}/bookings/${bookingId}/assign-driver`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ driverId }),
  });
  return parseAdminResponse(res, 'Unable to assign driver to this booking.');
};

export const getAdminPayouts = async () => {
  const res = await apiFetch(`${API_BASE_URL}/payouts`, {
    headers: authHeaders(),
  });
  return parseAdminResponse(res, 'Unable to load driver payouts.');
};

export const settleDriverPayout = async (payload) => {
  const res = await apiFetch(`${API_BASE_URL}/payouts/settle`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAdminResponse(res, 'Unable to settle driver payout.');
};

export const settleBatchDriverPayouts = async (payload) => {
  const res = await apiFetch(`${API_BASE_URL}/payouts/settle-batch`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAdminResponse(res, 'Unable to process batch payroll.');
};

export const updateAdminPayoutStatus = async (payoutId, payload) => {
  const res = await apiFetch(`${API_BASE_URL}/payouts/${payoutId}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAdminResponse(res, 'Unable to update payout status.');
};