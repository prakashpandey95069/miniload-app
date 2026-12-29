import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders } from './sessionStore';

const TICKETS_API_URL = getApiUrl('tickets');

export const createTicket = async ({ bookingId, category, subject, description }) => {
  const res = await apiFetch(TICKETS_API_URL, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ bookingId, category, subject, description }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Unable to submit support ticket.');
  }
  return data;
};

export const getMyTickets = async () => {
  const res = await apiFetch(`${TICKETS_API_URL}/my`, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Unable to load support tickets.');
  }
  return data.tickets || [];
};

export const getAllTicketsAdmin = async () => {
  const res = await apiFetch(TICKETS_API_URL, {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Unable to load support tickets.');
  }
  return data.tickets || [];
};

export const updateTicketAdmin = async (ticketId, { status, resolutionNote }) => {
  const res = await apiFetch(`${TICKETS_API_URL}/${ticketId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, resolutionNote }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Unable to update ticket status.');
  }
  return data;
};
