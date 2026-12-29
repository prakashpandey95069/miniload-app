import express from 'express';

import {
  estimateFare,
  createNewBooking,
  getMyBookings,
  getAvailableBookingsForDrivers,
  acceptBooking,
  updateStatus,
  cancelBooking,
  driverCancelBooking,
  getMyDriverBookings,
  getBookingByIdController,
  getBookingDriverProfile,
  markPaymentPaid,
  createBookingShareLink,
  revokeBookingShareLink,
  getSharedBookingPublic,
  triggerBookingSos,
  getDriverAnalytics,
  updateDriverShiftGoal,
} from '../controllers/bookingController.js';

import {
  authenticateUser,
  authorizeRoles,
  requireVerifiedDriver,
} from '../middlewares/authMiddleware.js';
import { createRateLimiter } from '../middlewares/securityMiddleware.js';

const router = express.Router();

const otpStatusLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'booking-otp-status',
  message: 'Too many OTP verification attempts. Please try again in a few minutes.',
});

const sosLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'booking-sos',
  message: 'Too many SOS requests. For immediate emergency, dial 112.',
});

// ==================================================
// PUBLIC READ-ONLY SHARED TRIP TRACKING (NO PII)
// IMPORTANT: MUST STAY ABOVE /:id
// ==================================================

router.get('/shared/:token', getSharedBookingPublic);

// ==================================================
// CUSTOMER
// ==================================================

router.post(
  '/estimate',
  authenticateUser,
  estimateFare
);

router.post(
  '/',
  authenticateUser,
  authorizeRoles('customer'),
  createNewBooking
);

router.get(
  '/my',
  authenticateUser,
  authorizeRoles('customer'),
  getMyBookings
);

router.patch(
  '/:id/cancel',
  authenticateUser,
  authorizeRoles('customer', 'admin'),
  cancelBooking
);

router.post(
  '/:id/share',
  authenticateUser,
  authorizeRoles('customer'),
  createBookingShareLink
);

router.delete(
  '/:id/share',
  authenticateUser,
  authorizeRoles('customer'),
  revokeBookingShareLink
);

router.post(
  '/:id/sos',
  sosLimiter,
  authenticateUser,
  authorizeRoles('customer', 'driver', 'admin'),
  triggerBookingSos
);

// ==================================================
// DRIVER
// ==================================================

router.get(
  '/available',
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  getAvailableBookingsForDrivers
);

router.get(
  '/driver/my',
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  getMyDriverBookings
);

router.get(
  '/driver/analytics',
  authenticateUser,
  authorizeRoles('driver'),
  getDriverAnalytics
);

router.put(
  '/driver/analytics/goal',
  authenticateUser,
  authorizeRoles('driver'),
  updateDriverShiftGoal
);

router.post(
  '/:id/accept',
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  acceptBooking
);

router.patch(
  '/:id/status',
  otpStatusLimiter,
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  updateStatus
);

router.patch(
  '/:id/driver-cancel',
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  driverCancelBooking
);

// ==================================================
// PAYMENT
// ==================================================

router.patch(
  '/:id/payment',
  authenticateUser,
  authorizeRoles('driver'),
  requireVerifiedDriver,
  markPaymentPaid
);

// ==================================================
// DRIVER PROFILE FOR A BOOKING (CUSTOMER / ADMIN)
// ==================================================

router.get(
  '/:id/driver-profile',
  authenticateUser,
  authorizeRoles('customer', 'admin'),
  getBookingDriverProfile
);

// ==================================================
// SINGLE BOOKING
// IMPORTANT: KEEP THIS LAST
// ==================================================

router.get(
  '/:id',
  authenticateUser,
  getBookingByIdController
);

export default router;