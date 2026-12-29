import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders, getAccessToken } from './sessionStore';

const API_BASE_URL = getApiUrl('bookings');

// =========================================
// AUTH HEADERS
// =========================================

const authHeaders = () => {
  const token = getAccessToken();

  if (!token) {
    throw new Error('You must be logged in to do this.');
  }

  return buildAuthHeaders({
    'Content-Type': 'application/json',
  });
};


// =========================================
// ESTIMATE FARE
// =========================================

export const estimateFare = async ({
  approxWeight,
  isFragile,
  pickupLat,
  pickupLng,
  dropLat,
  dropLng,
  stops = [],
}) => {
  const res = await apiFetch(
    `${API_BASE_URL}/estimate`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        approxWeight,
        isFragile,
        pickupLat,
        pickupLng,
        dropLat,
        dropLng,
        stops: Array.isArray(stops) ? stops : [],
      }),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch vehicle options'
    );
  }

  return data;
};


// =========================================
// CREATE BOOKING
// =========================================

export const createBooking = async (bookingData) => {
  const res = await apiFetch(`${API_BASE_URL}`, {
    method: 'POST',

    headers: {
      ...authHeaders(),
      'Content-Type': 'application/json',
    },

    body: JSON.stringify({
      pickupAddress: bookingData.pickup,
      dropAddress: bookingData.drop,

      pickupLat:
        bookingData.pickupLocation?.latitude,

      pickupLng:
        bookingData.pickupLocation?.longitude,

      dropLat:
        bookingData.dropLocation?.latitude,

      dropLng:
        bookingData.dropLocation?.longitude,

      goodsCategory:
        bookingData.goodsCategory,

      approxWeight:
        bookingData.approxWeight,

      isFragile:
        bookingData.isFragile,

      vehicleType:
        bookingData.vehicleType,

      applyReferralCredit: Boolean(
        bookingData.applyReferralCredit
      ),

      scheduledAt: bookingData.scheduledAt || null,
      stops: Array.isArray(bookingData.stops) ? bookingData.stops : [],
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message ||
      'Failed to create booking'
    );
  }

  return data;
};


// =========================================
// GET SINGLE BOOKING
// =========================================

export const getBookingById = async (bookingId) => {
  if (!bookingId) {
    throw new Error('Booking ID is required');
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}`,
    {
      method: 'GET',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch booking'
    );
  }

  return data;
};


// =========================================
// GET MY BOOKINGS
// =========================================

export const getMyBookings = async () => {
  const res = await apiFetch(
    `${API_BASE_URL}/my`,
    {
      method: 'GET',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch bookings'
    );
  }

  return data;
};


// =========================================
// GET AVAILABLE BOOKINGS FOR DRIVER
// =========================================

export const getAvailableBookings = async () => {
  const res = await apiFetch(
    `${API_BASE_URL}/available`,
    {
      method: 'GET',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch available bookings'
    );
  }

  return data;
};


// =========================================
// ACCEPT BOOKING
// =========================================

export const acceptBooking = async (bookingId) => {
  if (!bookingId) {
    throw new Error('Booking ID is required');
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}/accept`,
    {
      method: 'POST',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to accept booking'
    );
  }

  return data;
};


// =========================================
// UPDATE BOOKING STATUS
// =========================================

export const updateBookingStatus = async (
  bookingId,
  status,
  otp,
  coords = null
) => {
  if (!bookingId) {
    throw new Error('Booking ID is required');
  }

  if (!status) {
    throw new Error('Booking status is required');
  }

  const body = { status };
  if (otp !== undefined && otp !== null && String(otp).trim() !== '') {
    body.otp = String(otp).trim();
  }
  if (
    coords &&
    Number.isFinite(Number(coords.lat)) &&
    Number.isFinite(Number(coords.lng))
  ) {
    body.driverLat = Number(coords.lat);
    body.driverLng = Number(coords.lng);
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}/status`,
    {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(body),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to update status'
    );
  }

  return data;
};


// =========================================
// GET DRIVER BOOKINGS
// =========================================

export const getMyDriverBookings = async () => {
  const res = await apiFetch(
    `${API_BASE_URL}/driver/my`,
    {
      method: 'GET',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch driver bookings'
    );
  }

  return data;
};


export const markPaymentPaid = async (
  bookingId,
  paymentMethod,
  utrReference = ''
) => {
  if (!bookingId) {
    throw new Error(
      'Booking ID is required'
    );
  }

  const payload = { paymentMethod };
  if (typeof utrReference === 'string' && utrReference.trim()) {
    payload.utrReference = utrReference.trim().toUpperCase();
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}/payment`,
    {
      method: 'PATCH',

      headers: authHeaders(),

      body: JSON.stringify(payload),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message ||
        'Failed to update payment'
    );
  }

  return data;
};

// =========================================
// CANCEL BOOKING
// =========================================

export const cancelBooking = async (bookingId) => {
  if (!bookingId) {
    throw new Error('Booking ID is required');
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}/cancel`,
    {
      method: 'PATCH',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to cancel booking'
    );
  }

  return data;
};

// =========================================
// GET ASSIGNED DRIVER PROFILE FOR BOOKING
// =========================================

export const getBookingDriverProfile = async (bookingId) => {
  if (!bookingId) {
    throw new Error('Booking ID is required');
  }

  const res = await apiFetch(
    `${API_BASE_URL}/${bookingId}/driver-profile`,
    {
      method: 'GET',
      headers: authHeaders(),
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.message || 'Failed to fetch driver profile'
    );
  }

  return data;
};

// =========================================
// LIVE TRIP SHARE LINK (CREATE / REVOKE / PUBLIC READ)
// =========================================

export const createBookingShareLink = async (bookingId, regenerate = false) => {
  const res = await apiFetch(`${API_BASE_URL}/${bookingId}/share`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ regenerate }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to create share link.');
  }
  return data;
};

export const revokeBookingShareLink = async (bookingId) => {
  const res = await apiFetch(`${API_BASE_URL}/${bookingId}/share`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to revoke share link.');
  }
  return data;
};

export const getSharedBooking = async (token) => {
  const res = await apiFetch(`${API_BASE_URL}/shared/${encodeURIComponent(token)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Shared trip link is invalid or revoked.');
  }
  return data;
};

// =========================================
// SOS EMERGENCY SAFETY ALERT
// =========================================

export const triggerBookingSos = async (bookingId, { latitude = null, longitude = null, note = '' } = {}) => {
  const res = await apiFetch(`${API_BASE_URL}/${bookingId}/sos`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ latitude, longitude, note }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to send SOS alert.');
  }
  return data;
};

// =========================================
// DRIVER EARNINGS ANALYTICS & DAILY SHIFT GOALS
// =========================================

export const getDriverAnalytics = async (days = 7) => {
  const res = await apiFetch(`${API_BASE_URL}/driver/analytics?days=${days === 30 ? 30 : 7}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load earnings analytics.');
  }
  return data;
};

export const updateDriverShiftGoal = async ({ dailyTargetInr, dailyTripsTarget }) => {
  const res = await apiFetch(`${API_BASE_URL}/driver/analytics/goal`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ dailyTargetInr, dailyTripsTarget }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to update shift goal.');
  }
  return data;
};

