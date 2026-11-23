import express from 'express';

import {
  estimateFare,
  createNewBooking,
  getMyBookings,
  getAvailableBookingsForDrivers,
  acceptBooking,
  updateStatus,
  getMyDriverBookings,
  getBookingByIdController,
  markPaymentPaid,
} from '../controllers/bookingController.js';

import {
  authenticateUser,
  authorizeRoles,
  requireVerifiedDriver,
} from '../middlewares/authMiddleware.js';

const router = express.Router();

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
  createNewBooking
);

router.get(
  '/my',
  authenticateUser,
  getMyBookings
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
// SINGLE BOOKING
// IMPORTANT: KEEP THIS LAST
// ==================================================

router.get(
  '/:id',
  authenticateUser,
  getBookingByIdController
);

export default router;