import express from 'express';
import {
  registerUser,
  getAdminRegistrationStatus,
  registerAdminUser,
  loginUser,
  getCurrentSession,
  logoutUser,
  logoutAllSessions,
  changePassword,
  forgotPassword,
  resetPassword,
  getRecoveryCodesSummary,
  regenerateRecoveryCodes,
} from '../controllers/authController.js';
import { getUserProfile } from '../controllers/userController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';
import { createRateLimiter } from '../middlewares/securityMiddleware.js';

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: 'auth-login',
  message: 'Too many login requests from this network. Please try again in a few minutes.',
});

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyPrefix: 'auth-register',
  message: 'Too many sign-up attempts. Please wait a few minutes before trying again.',
});

const adminRegisterLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 6,
  keyPrefix: 'auth-admin-register',
  message: 'Too many admin registration attempts. Please wait 15 minutes before trying again.',
});

const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-pw-reset',
  message: 'Too many password reset requests. Please wait a few minutes before trying again.',
});

const passwordChangeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-change-pw',
  message: 'Too many password update attempts. Please try again later.',
});

// Public Auth & Password Recovery Routes
router.post('/register', registerLimiter, registerUser);
router.get('/admin/register-status', getAdminRegistrationStatus);
router.post('/admin/register', adminRegisterLimiter, registerAdminUser);
router.post('/login', loginLimiter, loginUser);
router.post('/logout', logoutUser);
router.post('/forgot-password', passwordResetLimiter, forgotPassword);
router.post('/reset-password', passwordResetLimiter, resetPassword);

// Protected Session, Profile, Password & Recovery Code Routes
router.get('/session', authenticateUser, getCurrentSession);
router.get('/me', authenticateUser, getUserProfile);
router.post('/logout-all', authenticateUser, logoutAllSessions);
router.post('/change-password', passwordChangeLimiter, authenticateUser, changePassword);
router.get('/recovery-codes', authenticateUser, getRecoveryCodesSummary);
router.post(
  '/recovery-codes/regenerate',
  passwordChangeLimiter,
  authenticateUser,
  regenerateRecoveryCodes
);

// Protected Admin-Only Route
router.get('/admin/dashboard', authenticateUser, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    message: 'Welcome to the Admin Dashboard!',
    adminId: req.user.id,
  });
});

export default router;