import net from 'net';
import * as webpush from 'web-push';
import {
  createNotification,
  getPushSubscriptionsByUser,
  deletePushSubscriptionByEndpoint,
  getNotificationPreferences,
} from '../models/notificationModel.js';

const EVENT_TYPE_TO_PREFERENCE = {
  driver_assigned: 'driver_assigned',
  driver_arriving_pickup: 'driver_arriving',
  goods_picked_up: 'delivery_progress',
  goods_delivered: 'delivery_progress',
  booking_cancelled: 'cancellations',
  payment_verified: 'payments',
  upi_reference_shared: 'payments',
  new_booking_nearby: 'nearby_loads',
};

let vapidKeys = null;
let vapidConfiguredFromEnv = false;

const initVapidConfig = () => {
  if (vapidKeys) return vapidKeys;

  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@miniload.app';

  if (envPublic && envPrivate) {
    vapidKeys = { publicKey: envPublic, privateKey: envPrivate, subject };
    vapidConfiguredFromEnv = true;
  } else {
    const generated = webpush.generateVAPIDKeys();
    vapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject,
    };
    vapidConfiguredFromEnv = false;
    console.warn(
      '⚠️ VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not set. Using ephemeral session VAPID keys for browser Web Push.'
    );
  }

  webpush.setVapidDetails(
    vapidKeys.subject,
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  return vapidKeys;
};

export const getVapidPublicKeyInfo = () => {
  const keys = initVapidConfig();
  return {
    publicKey: keys.publicKey,
    configuredFromEnv: vapidConfiguredFromEnv,
  };
};

const isPrivateOrLoopbackHost = (hostname) => {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Strip IPv6 brackets if present
  const bare = lower.replace(/^\[|\]$/g, '');
  const ipVersion = net.isIP(bare);

  if (ipVersion === 4) {
    const parts = bare.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return true; // Push service endpoints use public DNS hostnames, not raw IPs
  }

  if (ipVersion === 6) {
    return true;
  }

  return false;
};

export const isValidPushEndpoint = (endpoint) => {
  if (typeof endpoint !== 'string') return false;
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
};

export const sanitizeSafeTargetUrl = (url) => {
  if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) {
    return '/';
  }
  return url.slice(0, 255);
};

/**
 * Persists a notification in DB, emits real-time Socket.IO event for immediate
 * in-app toast & bell sync, and dispatches signed Web Push alerts to all of the
 * user's subscribed browsers. Automatically prunes expired (404/410) endpoints.
 *
 * Security note: Never pass handover OTPs into title or body.
 */
export const dispatchNotification = async ({
  io = null,
  userId,
  bookingId = null,
  eventType,
  title,
  body,
  targetUrl = '/',
}) => {
  if (!userId || !eventType || !title || !body) {
    return { notification: null, pushAttempted: 0, pushDelivered: 0, skippedByPreference: false };
  }

  const prefKey = EVENT_TYPE_TO_PREFERENCE[eventType];
  if (prefKey) {
    try {
      const prefs = await getNotificationPreferences(userId);
      if (prefs[prefKey] === false) {
        return {
          notification: null,
          pushAttempted: 0,
          pushDelivered: 0,
          skippedByPreference: true,
        };
      }
    } catch (err) {
      console.warn('⚠️ Preference lookup warning (defaulting to enabled):', err.message);
    }
  }

  const safeTargetUrl = sanitizeSafeTargetUrl(targetUrl);

  let notification = null;
  try {
    notification = await createNotification({
      userId,
      bookingId,
      eventType,
      title: String(title).slice(0, 160),
      body: String(body).slice(0, 500),
      targetUrl: safeTargetUrl,
    });
  } catch (err) {
    console.error('Persist Notification Error:', err.message);
    notification = {
      id: Date.now(),
      user_id: Number(userId),
      booking_id: bookingId ? Number(bookingId) : null,
      event_type: eventType,
      title: String(title).slice(0, 160),
      body: String(body).slice(0, 500),
      target_url: safeTargetUrl,
      is_read: false,
      created_at: new Date().toISOString(),
    };
  }

  if (io) {
    io.to(`user-${userId}`).emit('notification:received', notification);
  }

  let pushAttempted = 0;
  let pushDelivered = 0;

  try {
    initVapidConfig();
    const subscriptions = await getPushSubscriptionsByUser(userId);

    if (subscriptions.length > 0) {
      const payload = JSON.stringify({
        notificationId: notification.id,
        bookingId: notification.booking_id,
        eventType: notification.event_type,
        title: notification.title,
        body: notification.body,
        targetUrl: notification.target_url,
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        tag: bookingId
          ? `miniload-booking-${bookingId}-${eventType}`
          : `miniload-${eventType}-${notification.id}`,
        timestamp: Date.now(),
      });

      const deliveries = subscriptions.map(async (sub) => {
        if (!isValidPushEndpoint(sub.endpoint)) {
          await deletePushSubscriptionByEndpoint(sub.endpoint).catch(() => {});
          return;
        }

        pushAttempted += 1;
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload,
            { TTL: 3600 }
          );
          pushDelivered += 1;
        } catch (pushErr) {
          const status = pushErr?.statusCode;
          if (status === 404 || status === 410) {
            await deletePushSubscriptionByEndpoint(sub.endpoint).catch(() => {});
          } else {
            console.warn(
              `⚠️ Web Push delivery failed for user=${userId} (${status || pushErr.message})`
            );
          }
        }
      });

      await Promise.allSettled(deliveries);
    }
  } catch (err) {
    console.warn('⚠️ Push fan-out warning:', err.message);
  }

  return { notification, pushAttempted, pushDelivered };
};
