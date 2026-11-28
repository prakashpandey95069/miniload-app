import express from 'express';
import {
  getStats,
  getBookings,
  getPendingDriversList,
  getAllDriversList,
  getAllCustomersList,
  approveDriverHandler,
  rejectDriverHandler,
  assignDriverByAdminHandler,
  getPayoutsOverviewHandler,
  settleDriverPayoutHandler,
  settleBatchPayoutsHandler,
  updatePayoutStatusHandler,
} from '../controllers/adminController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/stats', authenticateUser, authorizeRoles('admin'), getStats);
router.get('/bookings', authenticateUser, authorizeRoles('admin'), getBookings);
router.post('/bookings/:id/assign-driver', authenticateUser, authorizeRoles('admin'), assignDriverByAdminHandler);
router.get('/drivers', authenticateUser, authorizeRoles('admin'), getAllDriversList);
router.get('/drivers/pending', authenticateUser, authorizeRoles('admin'), getPendingDriversList);
router.post('/drivers/:id/approve', authenticateUser, authorizeRoles('admin'), approveDriverHandler);
router.post('/drivers/:id/reject', authenticateUser, authorizeRoles('admin'), rejectDriverHandler);
router.get('/customers', authenticateUser, authorizeRoles('admin'), getAllCustomersList);

router.get('/payouts', authenticateUser, authorizeRoles('admin'), getPayoutsOverviewHandler);
router.post('/payouts/settle', authenticateUser, authorizeRoles('admin'), settleDriverPayoutHandler);
router.post('/payouts/settle-batch', authenticateUser, authorizeRoles('admin'), settleBatchPayoutsHandler);
router.patch('/payouts/:id/status', authenticateUser, authorizeRoles('admin'), updatePayoutStatusHandler);

export default router;