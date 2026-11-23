import express from 'express';
import { submitRating, getRatingForBooking, getMyDriverRating } from '../controllers/ratingController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/:bookingId', authenticateUser, authorizeRoles('customer'), submitRating);
router.get('/:bookingId', authenticateUser, getRatingForBooking);
router.get('/driver/me', authenticateUser, authorizeRoles('driver'), getMyDriverRating);

export default router;