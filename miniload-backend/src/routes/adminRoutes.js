import express from 'express';
import { getStats, getBookings, getPendingDriversList, approveDriverHandler, rejectDriverHandler } from '../controllers/adminController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/stats', authenticateUser, authorizeRoles('admin'), getStats);
router.get('/bookings', authenticateUser, authorizeRoles('admin'), getBookings);
router.get('/drivers/pending', authenticateUser, authorizeRoles('admin'), getPendingDriversList);
router.post('/drivers/:id/approve', authenticateUser, authorizeRoles('admin'), approveDriverHandler);
router.post('/drivers/:id/reject', authenticateUser, authorizeRoles('admin'), rejectDriverHandler);

export default router;