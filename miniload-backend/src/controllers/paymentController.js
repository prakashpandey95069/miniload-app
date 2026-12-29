import crypto from 'crypto';
import {
  getBookingById,
  saveBookingPaymentOrder,
  markBookingOnlinePaymentPaid,
  markBookingOnlinePaymentPaidByOrderId,
  saveBookingUpiReference,
} from '../models/bookingModel.js';
import { dispatchNotification } from '../services/notificationService.js';

const UPI_UTR_REGEX = /^[A-Za-z0-9]{10,24}$/;

const getRazorpayCredentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  return {
    keyId,
    keySecret,
    enabled: Boolean(keyId && keySecret),
  };
};

export const getPaymentConfig = (req, res) => {
  const { keyId, enabled } = getRazorpayCredentials();

  return res.status(200).json({
    razorpayEnabled: enabled,
    keyId: enabled ? keyId : null,
    upiId: process.env.MINILOAD_UPI_ID?.trim() || null,
    upiName: process.env.MINILOAD_UPI_NAME?.trim() || 'MiniLoad',
  });
};

export const createRazorpayOrder = async (req, res) => {
  const { bookingId } = req.body || {};

  if (!bookingId) {
    return res.status(400).json({ message: 'bookingId is required' });
  }

  const { keyId, keySecret, enabled } = getRazorpayCredentials();
  if (!enabled) {
    return res.status(503).json({
      message:
        'Online Razorpay gateway is not configured on this server yet. Please pay via UPI or Cash on delivery.',
    });
  }

  try {
    const booking = await getBookingById(bookingId, req.user.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (booking.status === 'cancelled') {
      return res.status(409).json({
        message: 'Cannot pay for a cancelled booking.',
      });
    }

    if (booking.payment_status === 'paid') {
      return res.status(409).json({
        message: 'This booking has already been paid.',
      });
    }

    // Amount strictly computed from server-stored fare (in paise)
    const fareRupees = Number(booking.estimated_fare);
    if (!Number.isFinite(fareRupees) || fareRupees <= 0) {
      return res.status(400).json({ message: 'Invalid booking fare amount.' });
    }

    const amountPaise = Math.round(fareRupees * 100);
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `miniload_booking_${booking.id}`,
        notes: {
          bookingId: String(booking.id),
          customerId: String(req.user.id),
        },
      }),
    });

    const rzpData = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !rzpData.id) {
      console.error('Razorpay Order Creation Failed:', rzpData);
      return res.status(502).json({
        message: 'Unable to initialize online payment order. Please try again or pay via UPI/Cash.',
      });
    }

    await saveBookingPaymentOrder(booking.id, req.user.id, rzpData.id);

    return res.status(200).json({
      orderId: rzpData.id,
      amount: rzpData.amount,
      currency: rzpData.currency || 'INR',
      keyId,
      bookingId: booking.id,
    });
  } catch (error) {
    console.error('Create Razorpay Order Error:', error);
    return res.status(500).json({
      message: 'Server error initializing payment order.',
    });
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  const {
    bookingId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body || {};

  if (
    !bookingId ||
    typeof razorpay_order_id !== 'string' ||
    typeof razorpay_payment_id !== 'string' ||
    typeof razorpay_signature !== 'string'
  ) {
    return res.status(400).json({
      message: 'Missing required payment verification fields.',
    });
  }

  const { keySecret, enabled } = getRazorpayCredentials();
  if (!enabled) {
    return res.status(503).json({
      message: 'Razorpay verification is not configured on this server.',
    });
  }

  try {
    const booking = await getBookingById(bookingId, req.user.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (booking.payment_status === 'paid') {
      return res.status(200).json({
        message: 'Payment already verified.',
        booking,
      });
    }

    if (!booking.payment_order_id || booking.payment_order_id !== razorpay_order_id) {
      return res.status(400).json({
        message: 'Payment order mismatch for this booking.',
      });
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const providedBuffer = Buffer.from(razorpay_signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    const signatureValid =
      providedBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(providedBuffer, expectedBuffer);

    if (!signatureValid) {
      return res.status(400).json({
        message: 'Payment signature verification failed.',
      });
    }

    const updatedBooking = await markBookingOnlinePaymentPaid(
      booking.id,
      req.user.id,
      razorpay_payment_id
    );

    if (!updatedBooking) {
      return res.status(409).json({
        message: 'Payment could not be recorded. Please refresh your booking.',
      });
    }

    const io = req.app.get('io');
    if (io) {
      const payload = {
        bookingId: updatedBooking.id,
        paymentStatus: updatedBooking.payment_status,
        paymentMethod: updatedBooking.payment_method,
        paidAt: updatedBooking.paid_at,
        transactionId: updatedBooking.payment_transaction_id,
      };

      io.to(`user-${updatedBooking.customer_id}`).emit('payment-completed', payload);
      if (updatedBooking.driver_id) {
        io.to(`user-${updatedBooking.driver_id}`).emit('payment-completed', payload);
      }
    }

    void dispatchNotification({
      io,
      userId: updatedBooking.customer_id,
      bookingId: updatedBooking.id,
      eventType: 'payment_verified',
      title: `Online payment verified — Booking #${updatedBooking.id}`,
      body: `₹${updatedBooking.estimated_fare} paid successfully via Razorpay.`,
      targetUrl: `/tracking/${updatedBooking.id}`,
    });

    if (updatedBooking.driver_id) {
      void dispatchNotification({
        io,
        userId: updatedBooking.driver_id,
        bookingId: updatedBooking.id,
        eventType: 'payment_verified',
        title: `Customer paid online — Booking #${updatedBooking.id}`,
        body: `₹${updatedBooking.estimated_fare} online payment has been verified for your trip.`,
        targetUrl: '/dashboard/driver',
      });
    }

    return res.status(200).json({
      message: 'Payment verified and recorded successfully.',
      booking: updatedBooking,
    });
  } catch (error) {
    console.error('Verify Razorpay Payment Error:', error);
    return res.status(500).json({
      message: 'Server error verifying payment.',
    });
  }
};

export const submitUpiReference = async (req, res) => {
  const { bookingId, utrReference } = req.body || {};

  if (!bookingId || typeof utrReference !== 'string') {
    return res.status(400).json({
      message: 'bookingId and a valid UPI UTR reference are required.',
    });
  }

  const cleanUtr = utrReference.trim().toUpperCase();
  if (!UPI_UTR_REGEX.test(cleanUtr)) {
    return res.status(400).json({
      message: 'Enter a valid 10-24 character alphanumeric UPI Transaction / UTR ID.',
    });
  }

  try {
    const updatedBooking = await saveBookingUpiReference(
      bookingId,
      req.user.id,
      cleanUtr
    );

    if (!updatedBooking) {
      return res.status(409).json({
        message: 'Unable to save UPI reference for this booking.',
      });
    }

    const io = req.app.get('io');
    if (io && updatedBooking.driver_id) {
      io.to(`user-${updatedBooking.driver_id}`).emit('upi-reference-submitted', {
        bookingId: updatedBooking.id,
        paymentReference: updatedBooking.payment_reference,
      });
    }

    if (updatedBooking.driver_id) {
      void dispatchNotification({
        io,
        userId: updatedBooking.driver_id,
        bookingId: updatedBooking.id,
        eventType: 'upi_reference_shared',
        title: `UPI reference shared — Booking #${updatedBooking.id}`,
        body: `Customer submitted UTR ${updatedBooking.payment_reference} for ₹${updatedBooking.estimated_fare}. Please verify receipt.`,
        targetUrl: '/dashboard/driver',
      });
    }

    return res.status(200).json({
      message: 'UPI reference shared with your driver for verification.',
      booking: updatedBooking,
    });
  } catch (error) {
    console.error('Submit UPI Reference Error:', error);
    return res.status(500).json({
      message: 'Server error saving UPI reference.',
    });
  }
};

export const handleRazorpayWebhook = async (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  if (!webhookSecret) {
    return res.status(503).json({
      message: 'Razorpay webhook secret is not configured.',
    });
  }

  const signatureHeader = req.headers['x-razorpay-signature'];
  if (typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    return res.status(400).json({ message: 'Missing webhook signature.' });
  }

  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const isValid =
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf);

  if (!isValid) {
    return res.status(400).json({ message: 'Invalid webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ message: 'Invalid webhook JSON payload.' });
  }

  const eventType = event?.event;
  if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
    return res.status(200).json({ received: true, ignored: true });
  }

  const paymentEntity = event?.payload?.payment?.entity;
  const orderEntity = event?.payload?.order?.entity;
  const orderId = paymentEntity?.order_id || orderEntity?.id;
  const transactionId = paymentEntity?.id || orderEntity?.id || null;

  if (!orderId || !transactionId) {
    return res.status(200).json({ received: true, updated: false });
  }

  try {
    const updatedBooking = await markBookingOnlinePaymentPaidByOrderId(
      String(orderId),
      String(transactionId)
    );

    if (updatedBooking) {
      const io = req.app.get('io');
      if (io) {
        const payload = {
          bookingId: updatedBooking.id,
          paymentStatus: updatedBooking.payment_status,
          paymentMethod: updatedBooking.payment_method,
          paidAt: updatedBooking.paid_at,
          transactionId: updatedBooking.payment_transaction_id,
        };
        io.to(`user-${updatedBooking.customer_id}`).emit('payment-completed', payload);
        io.to('admins').emit('payment-completed', payload);
        if (updatedBooking.driver_id) {
          io.to(`user-${updatedBooking.driver_id}`).emit('payment-completed', payload);
        }
      }

      void dispatchNotification({
        io,
        userId: updatedBooking.customer_id,
        bookingId: updatedBooking.id,
        eventType: 'payment_verified',
        title: `Online payment verified — Booking #${updatedBooking.id}`,
        body: `₹${updatedBooking.estimated_fare} payment confirmed automatically via Razorpay.`,
        targetUrl: `/tracking/${updatedBooking.id}`,
      });

      if (updatedBooking.driver_id) {
        void dispatchNotification({
          io,
          userId: updatedBooking.driver_id,
          bookingId: updatedBooking.id,
          eventType: 'payment_verified',
          title: `Customer paid online — Booking #${updatedBooking.id}`,
          body: `₹${updatedBooking.estimated_fare} online payment has been confirmed for your trip.`,
          targetUrl: '/dashboard/driver',
        });
      }
    }

    return res.status(200).json({
      received: true,
      updated: Boolean(updatedBooking),
    });
  } catch (error) {
    console.error('Razorpay Webhook Processing Error:', error);
    return res.status(500).json({ message: 'Failed to process Razorpay webhook.' });
  }
};

export const refundRazorpayPayment = async ({
  paymentId,
  amountPaise,
  bookingId,
  reason = 'Booking cancelled',
}) => {
  const { keyId, keySecret, enabled } = getRazorpayCredentials();
  const safeAmountPaise = Math.max(0, Math.round(Number(amountPaise) || 0));

  if (!paymentId || safeAmountPaise <= 0) {
    return { refunded: false, status: 'skipped', refundId: null };
  }

  if (!enabled) {
    return {
      refunded: false,
      status: 'refund_pending',
      refundId: null,
      error: 'Razorpay credentials not configured',
    };
  }

  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(String(paymentId))}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: safeAmountPaise,
          speed: 'normal',
          notes: {
            bookingId: String(bookingId),
            reason: String(reason).slice(0, 120),
          },
        }),
      }
    );

    const data = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !data?.id) {
      console.error('Razorpay Refund API failed:', rzpRes.status, data);
      return {
        refunded: false,
        status: 'refund_pending',
        refundId: null,
        error: data?.error?.description || 'Refund request could not be completed automatically.',
      };
    }

    return {
      refunded: true,
      status: 'refunded',
      refundId: String(data.id),
    };
  } catch (err) {
    console.error('Razorpay Refund Network Error:', err.message);
    return {
      refunded: false,
      status: 'refund_pending',
      refundId: null,
      error: err.message,
    };
  }
};

