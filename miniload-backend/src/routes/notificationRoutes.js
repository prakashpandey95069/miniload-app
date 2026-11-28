import express from 'express';
import { authenticateUser } from '../middlewares/authMiddleware.js';
import { createRateLimiter } from '../middlewares/securityMiddleware.js';
import {
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
  getMyNotifications,
  markSingleNotificationRead,
  markAllMyNotificationsRead,
  sendTestNotification,
  getMyNotificationPreferences,
  updateMyNotificationPreferences,
} from '../controllers/notificationController.js';

const router = express.Router();

const testNotificationLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 10,
  keyPrefix: 'push-test',
  message: 'Please wait a moment before sending another test notification.',
});

router.use(authenticateUser);

router.get('/vapid-public-key', getVapidPublicKey);
router.get('/preferences', getMyNotificationPreferences);
router.patch('/preferences', updateMyNotificationPreferences);
router.get('/', getMyNotifications);
router.post('/subscribe', subscribePush);
router.post('/unsubscribe', unsubscribePush);
router.patch('/read-all', markAllMyNotificationsRead);
router.patch('/:id/read', markSingleNotificationRead);
router.post('/test', testNotificationLimiter, sendTestNotification);

export default router;
