import { getApiUrl } from './config';

const API_BASE_URL = getApiUrl('admin');

const authHeaders = () => {
  const token = localStorage.getItem('miniload_token');
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

export const getAdminStats = async () => {
  const res = await fetch(`${API_BASE_URL}/stats`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch stats');
  return data;
};

export const getAdminBookings = async (limit = 100) => {
  const res = await fetch(`${API_BASE_URL}/bookings?limit=${limit}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch bookings');
  return data;
};

export const getPendingDrivers = async () => {
  const res = await fetch(`${API_BASE_URL}/drivers/pending`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch pending drivers');
  return data;
};

export const getAdminDrivers = async () => {
  const res = await fetch(`${API_BASE_URL}/drivers`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch drivers');
  return data;
};

export const getAdminCustomers = async () => {
  const res = await fetch(`${API_BASE_URL}/customers`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch customers');
  return data;
};

export const approveDriver = async (id) => {
  const res = await fetch(`${API_BASE_URL}/drivers/${id}/approve`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to approve driver');
  return data;
};

export const rejectDriver = async (id, reviewNotes = '') => {
  const res = await fetch(`${API_BASE_URL}/drivers/${id}/reject`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ reviewNotes }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to reject driver');
  return data;
};

export const assignDriverToBookingAdmin = async (bookingId, driverId) => {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/assign-driver`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ driverId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to assign driver');
  return data;
};

export const getAdminPayouts = async () => {
  const res = await fetch(`${API_BASE_URL}/payouts`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch driver payouts');
  return data;
};

export const settleDriverPayout = async (payload) => {
  const res = await fetch(`${API_BASE_URL}/payouts/settle`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to settle driver payout');
  return data;
};

export const settleBatchDriverPayouts = async (payload) => {
  const res = await fetch(`${API_BASE_URL}/payouts/settle-batch`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to process batch payroll');
  return data;
};

export const updateAdminPayoutStatus = async (payoutId, payload) => {
  const res = await fetch(`${API_BASE_URL}/payouts/${payoutId}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update payout status');
  return data;
};