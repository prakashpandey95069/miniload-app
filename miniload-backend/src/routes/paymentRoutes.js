import express from 'express';
import {
  getPaymentConfig,
  createRazorpayOrder,
  verifyRazorpayPayment,
  submitUpiReference,
} from '../controllers/paymentController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/config', authenticateUser, getPaymentConfig);
router.post(
  '/create-order',
  authenticateUser,
  authorizeRoles('customer'),
  createRazorpayOrder
);
router.post(
  '/verify-razorpay',
  authenticateUser,
  authorizeRoles('customer'),
  verifyRazorpayPayment
);
router.post(
  '/submit-upi-reference',
  authenticateUser,
  authorizeRoles('customer'),
  submitUpiReference
);

export default router;
