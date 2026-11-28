import express from 'express';
import { getMyKycStatus, submitMyKyc } from '../controllers/kycController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/me', authenticateUser, authorizeRoles('driver'), getMyKycStatus);
router.post('/submit', authenticateUser, authorizeRoles('driver'), submitMyKyc);

export default router;
