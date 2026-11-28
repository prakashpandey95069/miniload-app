import express from 'express';
import { authenticateUser } from '../middlewares/authMiddleware.js';
import { createRateLimiter } from '../middlewares/securityMiddleware.js';
import {
  getMyReferralDashboard,
  applyReferralCodeController,
} from '../controllers/referralController.js';

const router = express.Router();

const applyReferralLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'referral-apply',
  message: 'Too many referral code attempts. Please try again shortly.',
});

router.use(authenticateUser);

router.get('/me', getMyReferralDashboard);
router.post('/apply', applyReferralLimiter, applyReferralCodeController);

export default router;
