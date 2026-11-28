import express from 'express';
import {
  registerUser,
  loginUser,
  changePassword,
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

const passwordChangeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-change-pw',
  message: 'Too many password update attempts. Please try again later.',
});

// Public Routes
router.post('/register', registerLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);

// Protected User Profile & Password Routes
router.get('/me', authenticateUser, getUserProfile);
router.post('/change-password', passwordChangeLimiter, authenticateUser, changePassword);

// Protected Admin-Only Route
router.get('/admin/dashboard', authenticateUser, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    message: 'Welcome to the Admin Dashboard!',
    adminId: req.user.id,
  });
});

export default router;