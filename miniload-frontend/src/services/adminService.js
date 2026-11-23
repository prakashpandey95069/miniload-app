const API_BASE_URL = 'http://localhost:5000/api/admin';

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

export const getAdminBookings = async () => {
  const res = await fetch(`${API_BASE_URL}/bookings`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch bookings');
  return data;
};

export const getPendingDrivers = async () => {
  const res = await fetch(`${API_BASE_URL}/drivers/pending`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to fetch pending drivers');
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

export const rejectDriver = async (id) => {
  const res = await fetch(`${API_BASE_URL}/drivers/${id}/reject`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to reject driver');
  return data;
};