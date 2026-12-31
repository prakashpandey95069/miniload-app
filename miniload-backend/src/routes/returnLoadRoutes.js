import express from 'express';
import { authenticateUser } from '../middlewares/authMiddleware.js';
import {
  browseReturnTrucks,
  createReturnTruck,
  closeReturnTruck,
  submitReturnLoadOffer,
  getMyReturnActivity,
  respondToReturnOffer,
} from '../controllers/returnLoadController.js';

const router = express.Router();

// Public browse so transport companies can see live return trucks & savings immediately
router.get('/', browseReturnTrucks);

// Authenticated actions
router.get('/my', authenticateUser, getMyReturnActivity);
router.post('/trucks', authenticateUser, createReturnTruck);
router.patch('/trucks/:id/close', authenticateUser, closeReturnTruck);
router.post('/trucks/:id/offers', authenticateUser, submitReturnLoadOffer);
router.patch('/offers/:offerId/respond', authenticateUser, respondToReturnOffer);

export default router;
