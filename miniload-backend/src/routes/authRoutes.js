import express from 'express';
import { registerUser, loginUser } from '../controllers/authController.js';
import { getUserProfile } from '../controllers/userController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public Routes
router.post('/register', registerUser);
router.post('/login', loginUser);

// Protected User Profile Route
router.get('/me', authenticateUser, getUserProfile);

// Protected Admin-Only Route
router.get('/admin/dashboard', authenticateUser, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    message: 'Welcome to the Admin Dashboard!',
    adminId: req.user.id,
  });
});

export default router;