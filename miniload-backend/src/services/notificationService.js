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

export const EVENT_ALERT_PROFILES = {
  new_booking_nearby: {
    soundUrl: '/sounds/new-ride.wav',
    vibrate: [400, 150, 400, 150, 600, 150, 400],
    requireInteraction: true,
    urgency: 'high',
    channel: 'new-ride-alerts',
    actions: [
      { action: 'open', title: 'View & Accept Ride' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  },
  goods_picked_up: {
    soundUrl: '/sounds/ride-picked-up.wav',
    vibrate: [180, 90, 260, 90, 180],
    requireInteraction: true,
    urgency: 'high',
    channel: 'pickup-updates',
    actions: [{ action: 'open', title: 'Track Live Ride' }],
  },
  driver_assigned: {
    soundUrl: '/sounds/driver-assigned.wav',
    vibrate: [220, 100, 220],
    requireInteraction: true,
    urgency: 'high',
    channel: 'ride-updates',
    actions: [{ action: 'open', title: 'Track Driver' }],
  },
  driver_arriving_pickup: {
    soundUrl: '/sounds/driver-assigned.wav',
    vibrate: [250, 100, 250, 100, 250],
    requireInteraction: true,
    urgency: 'high',
    channel: 'ride-updates',
    actions: [{ action: 'open', title: 'Open OTP & Tracking' }],
  },
  goods_delivered: {
    soundUrl: '/sounds/ride-delivered.wav',
    vibrate: [140, 80, 140, 80, 320],
    requireInteraction: false,
    urgency: 'normal',
    channel: 'ride-updates',
    actions: [{ action: 'open', title: 'View Receipt' }],
  },
  payment_verified: {
    soundUrl: '/sounds/ride-delivered.wav',
    vibrate: [140, 80, 220],
    requireInteraction: false,
    urgency: 'normal',
    channel: 'payments',
    actions: [{ action: 'open', title: 'View Details' }],
  },
  upi_reference_shared: {
    soundUrl: '/sounds/driver-assigned.wav',
    vibrate: [180, 90, 180],
    requireInteraction: true,
    urgency: 'high',
    channel: 'payments',
    actions: [{ action: 'open', title: 'Verify UPI' }],
  },
  booking_cancelled: {
    soundUrl: '/sounds/ride-alert.wav',
    vibrate: [500, 200, 500, 200, 500],
    requireInteraction: true,
    urgency: 'high',
    channel: 'urgent-alerts',
    actions: [{ action: 'open', title: 'Open Booking' }],
  },
  post_accept_cancellation: {
    soundUrl: '/sounds/ride-alert.wav',
    vibrate: [350, 150, 350],
    requireInteraction: true,
    urgency: 'high',
    channel: 'urgent-alerts',
    actions: [{ action: 'open', title: 'Inspect Booking' }],
  },
  sos_emergency: {
    soundUrl: '/sounds/ride-alert.wav',
    vibrate: [600, 150, 600, 150, 600, 150, 600],
    requireInteraction: true,
    urgency: 'high',
    channel: 'sos-alerts',
    actions: [{ action: 'open', title: 'Open Safety Console' }],
  },
  system_test: {
    soundUrl: '/sounds/driver-assigned.wav',
    vibrate: [200, 100, 200],
    requireInteraction: false,
    urgency: 'high',
    channel: 'test-alerts',
    actions: [{ action: 'open', title: 'Open MiniLoad' }],
  },
  return_offer_received: {
    soundUrl: '/sounds/new-ride.wav',
    vibrate: [400, 150, 400, 150, 600],
    requireInteraction: true,
    urgency: 'high',
    channel: 'return-load-offers',
    actions: [{ action: 'open', title: 'View & Respond Offer' }],
  },
  return_offer_countered: {
    soundUrl: '/sounds/driver-assigned.wav',
    vibrate: [220, 100, 220],
    requireInteraction: true,
    urgency: 'high',
    channel: 'return-load-offers',
    actions: [{ action: 'open', title: 'Review Counter Offer' }],
  },
  return_offer_accepted: {
    soundUrl: '/sounds/ride-delivered.wav',
    vibrate: [150, 80, 150, 80, 350],
    requireInteraction: true,
    urgency: 'high',
    channel: 'return-load-deals',
    actions: [{ action: 'open', title: 'View Confirmed Deal' }],
  },
};

const DEFAULT_ALERT_PROFILE = {
  soundUrl: '/sounds/driver-assigned.wav',
  vibrate: [150, 80, 150],
  requireInteraction: false,
  urgency: 'normal',
  channel: 'general',
  actions: [{ action: 'open', title: 'Open MiniLoad' }],
};

export const getAlertProfile = (eventType) =>
  EVENT_ALERT_PROFILES[eventType] || DEFAULT_ALERT_PROFILE;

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
 * OS/sound sync, and dispatches high-urgency signed Web Push alerts directly to
 * all of the user's subscribed mobile/desktop devices. Automatically prunes
 * expired (404/410) endpoints.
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
  soundEventType = null,
  skipPreferenceCheck = false,
}) => {
  if (!userId || !eventType || !title || !body) {
    return { notification: null, pushAttempted: 0, pushDelivered: 0, skippedByPreference: false };
  }

  const prefKey = EVENT_TYPE_TO_PREFERENCE[eventType];
  if (prefKey && !skipPreferenceCheck) {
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
  const profile = getAlertProfile(soundEventType || eventType);
  const notificationTag = bookingId
    ? `miniload-booking-${bookingId}-${eventType}`
    : `miniload-${eventType}`;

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

  const resolvedTag = bookingId
    ? notificationTag
    : `miniload-${eventType}-${notification.id}`;

  const socketPayload = {
    ...notification,
    sound_event_type: soundEventType || eventType,
    sound_url: profile.soundUrl,
    vibrate: profile.vibrate,
    require_interaction: profile.requireInteraction,
    tag: resolvedTag,
    actions: profile.actions,
  };

  if (io) {
    io.to(`user-${userId}`).emit('notification:received', socketPayload);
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
        soundEventType: soundEventType || eventType,
        title: notification.title,
        body: notification.body,
        targetUrl: notification.target_url,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        sound: profile.soundUrl,
        vibrate: profile.vibrate,
        requireInteraction: profile.requireInteraction,
        channel: profile.channel,
        actions: profile.actions,
        tag: resolvedTag,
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
            {
              TTL: 3600,
              urgency: profile.urgency,
              headers: {
                Urgency: profile.urgency,
              },
            }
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

  return { notification: socketPayload, pushAttempted, pushDelivered };
};

