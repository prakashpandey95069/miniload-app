import { apiFetch } from '../utils/errorMessages';
import { getApiUrl } from './config';
import { buildAuthHeaders, getAccessToken } from './sessionStore';

const API_BASE_URL = getApiUrl('payments');

const authHeaders = () => {
  const token = getAccessToken();
  if (!token) {
    throw new Error('You must be logged in to make a payment.');
  }

  return buildAuthHeaders({
    'Content-Type': 'application/json',
  });
};

export const getPaymentConfig = async () => {
  const res = await apiFetch(`${API_BASE_URL}/config`, {
    method: 'GET',
    headers: authHeaders(),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load payment configuration');
  }

  return data;
};

export const createRazorpayOrder = async (bookingId) => {
  const res = await apiFetch(`${API_BASE_URL}/create-order`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ bookingId }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Unable to start online payment');
  }

  return data;
};

export const verifyRazorpayPayment = async ({
  bookingId,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) => {
  const res = await apiFetch(`${API_BASE_URL}/verify-razorpay`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      bookingId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Payment verification failed');
  }

  return data;
};

export const submitUpiReference = async (bookingId, utrReference) => {
  const res = await apiFetch(`${API_BASE_URL}/submit-upi-reference`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ bookingId, utrReference }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to submit UPI reference');
  }

  return data;
};

export const loadRazorpayCheckoutScript = () => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.getElementById('razorpay-checkout-sdk');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.id = 'razorpay-checkout-sdk';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};
