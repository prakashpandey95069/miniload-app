import express from 'express';

import {
  estimateFare,
  createNewBooking,
  getMyBookings,
  getAvailableBookingsForDrivers,
  acceptBooking,
  updateStatus,
  cancelBooking,
  getMyDriverBookings,
  getBookingByIdController,
  getBookingDriverProfile,
  markPaymentPaid,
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