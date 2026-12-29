import {
  upsertPushSubscription,
  getPushSubscriptionsByUser,
  deletePushSubscriptionByEndpoint,
  getNotificationsByUser,
  markNotificationRead,
  markAllNotificationsRead,
  ALLOWED_PREFERENCE_KEYS,
  getNotificationPreferences,
  upsertNotificationPreferences,
} from '../models/notificationModel.js';
import {
  getVapidPublicKeyInfo,
  isValidPushEndpoint,
  dispatchNotification,
} from '../services/notificationService.js';

const BASE64URL_KEY_REGEX = /^[A-Za-z0-9\-_=]{16,256}$/;

export const getVapidPublicKey = (req, res) => {
  try {
    const info = getVapidPublicKeyInfo();
    return res.status(200).json(info);
  } catch (error) {
    console.error('Get VAPID Key Error:', error);
    return res.status(500).json({
      message: 'Push notification service is temporarily unavailable.',
    });
  }
};

export const subscribePush = async (req, res) => {
  const { subscription } = req.body || {};
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;

  if (!isValidPushEndpoint(endpoint)) {
    return res.status(400).json({
      message: 'A valid HTTPS browser push endpoint is required.',
    });
  }

  if (
    typeof p256dh !== 'string' ||
    typeof auth !== 'string' ||
    !BASE64URL_KEY_REGEX.test(p256dh) ||
    !BASE64URL_KEY_REGEX.test(auth)
  ) {
    return res.status(400).json({
      message: 'Invalid browser push encryption keys.',
    });
  }

  try {
    const userAgent = (req.headers['user-agent'] || '').slice(0, 255) || null;
    const saved = await upsertPushSubscription({
      userId: req.user.id,
      endpoint: endpoint.trim(),
      p256dh,
      auth,
      userAgent,
    });

    return res.status(201).json({
      message: 'Browser push notifications enabled.',
      subscription: {
        id: saved.id,
        endpoint: saved.endpoint,
      },
    });
  } catch (error) {
    console.error('Subscribe Push Error:', error);
    return res.status(500).json({
      message: 'Unable to save browser push subscription.',
    });
  }
};

export const unsubscribePush = async (req, res) => {
  const { endpoint } = req.body || {};

  if (typeof endpoint !== 'string' || !endpoint.trim()) {
    return res.status(400).json({
      message: 'Push subscription endpoint is required.',
    });
  }

  try {
    await deletePushSubscriptionByEndpoint(endpoint.trim(), req.user.id);
    return res.status(200).json({
      message: 'Browser push notifications disabled for this device.',
    });
  } catch (error) {
    console.error('Unsubscribe Push Error:', error);
    return res.status(500).json({
      message: 'Unable to remove browser push subscription.',
    });
  }
};

export const getMyNotifications = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const [notifications, subscriptions] = await Promise.all([
      getNotificationsByUser(req.user.id, limit),
      getPushSubscriptionsByUser(req.user.id),
    ]);

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    return res.status(200).json({
      notifications,
      unreadCount,
      subscriptionCount: subscriptions.length,
    });
  } catch (error) {
    console.error('Get Notifications Error:', error);
    return res.status(500).json({
      message: 'Server error fetching notifications.',
    });
  }
};

export const markSingleNotificationRead = async (req, res) => {
  const notificationId = Number(req.params.id);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return res.status(400).json({ message: 'Invalid notification id.' });
  }

  try {
    const updated = await markNotificationRead(notificationId, req.user.id);
    if (!updated) {
      return res.status(404).json({ message: 'Notification not found.' });
    }

    return res.status(200).json({ notification: updated });
  } catch (error) {
    console.error('Mark Notification Read Error:', error);
    return res.status(500).json({
      message: 'Server error updating notification.',
    });
  }
};

export const markAllMyNotificationsRead = async (req, res) => {
  try {
    await markAllNotificationsRead(req.user.id);
    return res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('Mark All Read Error:', error);
    return res.status(500).json({
      message: 'Server error updating notifications.',
    });
  }
};

export const sendTestNotification = async (req, res) => {
  try {
    const io = req.app.get('io');
    const role = req.user.role;
    const requestedType = String(req.body?.type || 'default').toLowerCase();

    const defaultTargetUrl =
      role === 'driver'
        ? '/dashboard/driver'
        : role === 'admin'
        ? '/dashboard/admin'
        : '/dashboard/user';

    let eventType = 'system_test';
    let soundEventType = 'system_test';
    let title = 'MiniLoad Alerts Active';
    let body =
      role === 'driver'
        ? 'You are all set to receive instant cargo requests, cancellations, and payment updates.'
        : 'You are all set to receive real-time driver assignment, pickup arrival, and delivery alerts.';
    let targetUrl = defaultTargetUrl;

    if (requestedType === 'new_ride') {
      eventType = 'new_booking_nearby';
      soundEventType = 'new_booking_nearby';
      title = 'Test New Ride Request — ₹380 (tata ace)';
      body = '0.8 km away • Urgent dispatch alert tone preview for nearest drivers.';
      targetUrl = '/dashboard/driver';
    } else if (requestedType === 'picked_up') {
      eventType = 'goods_picked_up';
      soundEventType = 'goods_picked_up';
      title = 'Test Goods Picked Up — On the way';
      body = 'Cargo loaded! Distinct pickup confirmation alert tone preview.';
      targetUrl = defaultTargetUrl;
    }

    const result = await dispatchNotification({
      io,
      userId: req.user.id,
      bookingId: null,
      eventType,
      soundEventType,
      title,
      body,
      targetUrl,
      skipPreferenceCheck: true,
    });

    return res.status(200).json({
      message:
        result.pushDelivered > 0
          ? 'Direct mobile notification sent to your device!'
          : 'Alert sent. Enable browser notifications on your phone for lock-screen delivery.',
      pushAttempted: result.pushAttempted,
      pushDelivered: result.pushDelivered,
      notification: result.notification,
    });
  } catch (error) {
    console.error('Send Test Notification Error:', error);
    return res.status(500).json({
      message: 'Server error sending test notification.',
    });
  }
};

export const getMyNotificationPreferences = async (req, res) => {
  try {
    const preferences = await getNotificationPreferences(req.user.id);
    return res.status(200).json({ preferences });
  } catch (error) {
    console.error('Get Notification Preferences Error:', error);
    return res.status(500).json({
      message: 'Server error fetching notification preferences.',
    });
  }
};

export const updateMyNotificationPreferences = async (req, res) => {
  const payload = req.body?.preferences ?? req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({
      message: 'Notification preferences object is required.',
    });
  }

  const sanitized = {};
  for (const key of ALLOWED_PREFERENCE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) {
      if (typeof payload[key] !== 'boolean') {
        return res.status(400).json({
          message: `Preference "${key}" must be a boolean value.`,
        });
      }
      sanitized[key] = payload[key];
    }
  }

  if (Object.keys(sanitized).length === 0) {
    return res.status(400).json({
      message: 'No valid notification preference fields were provided.',
    });
  }

  try {
    const preferences = await upsertNotificationPreferences(req.user.id, sanitized);
    return res.status(200).json({
      message: 'Notification preferences updated.',
      preferences,
    });
  } catch (error) {
    console.error('Update Notification Preferences Error:', error);
    return res.status(500).json({
      message: 'Server error saving notification preferences.',
    });
  }
};
