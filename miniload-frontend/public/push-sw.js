/* MiniLoad Dedicated Mobile Web Push Service Worker */

const SW_DEFAULT_ICON = '/pwa-192x192.png';
const SW_DEFAULT_BADGE = '/pwa-192x192.png';

const SW_ALERT_PROFILES = {
  new_booking_nearby: {
    sound: '/sounds/new-ride.wav',
    vibrate: [400, 150, 400, 150, 600, 150, 400],
    requireInteraction: true,
    actions: [
      { action: 'open', title: 'View & Accept Ride' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  },
  goods_picked_up: {
    sound: '/sounds/ride-picked-up.wav',
    vibrate: [180, 90, 260, 90, 180],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Track Live Ride' }],
  },
  driver_assigned: {
    sound: '/sounds/driver-assigned.wav',
    vibrate: [220, 100, 220],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Track Driver' }],
  },
  driver_arriving_pickup: {
    sound: '/sounds/driver-assigned.wav',
    vibrate: [250, 100, 250, 100, 250],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Open OTP & Tracking' }],
  },
  goods_delivered: {
    sound: '/sounds/ride-delivered.wav',
    vibrate: [140, 80, 140, 80, 320],
    requireInteraction: false,
    actions: [{ action: 'open', title: 'View Receipt' }],
  },
  booking_cancelled: {
    sound: '/sounds/ride-alert.wav',
    vibrate: [500, 200, 500, 200, 500],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Open Booking' }],
  },
  sos_emergency: {
    sound: '/sounds/ride-alert.wav',
    vibrate: [600, 150, 600, 150, 600, 150, 600],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Open Safety Console' }],
  },
  return_offer_received: {
    sound: '/sounds/new-ride.wav',
    vibrate: [400, 150, 400, 150, 600],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'View & Respond Offer' }],
  },
  return_offer_countered: {
    sound: '/sounds/driver-assigned.wav',
    vibrate: [220, 100, 220],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'Review Counter Offer' }],
  },
  return_offer_accepted: {
    sound: '/sounds/ride-delivered.wav',
    vibrate: [150, 80, 150, 80, 350],
    requireInteraction: true,
    actions: [{ action: 'open', title: 'View Confirmed Deal' }],
  },
};

const getSwProfile = (eventType) =>
  SW_ALERT_PROFILES[eventType] || {
    sound: '/sounds/driver-assigned.wav',
    vibrate: [150, 80, 150],
    requireInteraction: false,
    actions: [{ action: 'open', title: 'Open MiniLoad' }],
  };

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

const sanitizeTargetUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return '/';
  }
  return rawUrl;
};

self.addEventListener('push', (event) => {
  let data = {
    title: 'MiniLoad Ride Update',
    body: 'You have a new update on your MiniLoad delivery.',
    targetUrl: '/',
    icon: SW_DEFAULT_ICON,
    badge: SW_DEFAULT_BADGE,
    tag: 'miniload-ride-update',
    eventType: 'system_test',
    soundEventType: 'system_test',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = {
        ...data,
        ...parsed,
        targetUrl: sanitizeTargetUrl(parsed.targetUrl),
      };
    } catch {
      const text = event.data.text();
      if (text) {
        data.body = text;
      }
    }
  }

  const profile = getSwProfile(data.soundEventType || data.eventType);
  const soundUrl = data.sound || profile.sound;
  const vibratePattern = Array.isArray(data.vibrate) ? data.vibrate : profile.vibrate;
  const requireInteraction =
    typeof data.requireInteraction === 'boolean'
      ? data.requireInteraction
      : profile.requireInteraction;
  const actions =
    Array.isArray(data.actions) && data.actions.length > 0
      ? data.actions
      : profile.actions;

  const notificationOptions = {
    body: data.body,
    icon: data.icon && data.icon.endsWith('.png') ? data.icon : SW_DEFAULT_ICON,
    badge: data.badge && data.badge.endsWith('.png') ? data.badge : SW_DEFAULT_BADGE,
    tag: data.tag || 'miniload-ride-update',
    renotify: true,
    silent: false,
    requireInteraction,
    vibrate: vibratePattern,
    sound: soundUrl,
    timestamp: data.timestamp || Date.now(),
    actions,
    data: {
      targetUrl: sanitizeTargetUrl(data.targetUrl),
      bookingId: data.bookingId || null,
      notificationId: data.notificationId || null,
      eventType: data.eventType || null,
      soundEventType: data.soundEventType || data.eventType || null,
      soundUrl,
    },
  };

  const notifyClientsPromise = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        client.postMessage({
          type: 'MINILOAD_PUSH_RECEIVED',
          notificationId: data.notificationId || null,
          bookingId: data.bookingId || null,
          eventType: data.eventType || null,
          soundEventType: data.soundEventType || data.eventType || null,
          soundUrl,
          vibrate: vibratePattern,
          tag: notificationOptions.tag,
        });
      }
    })
    .catch(() => {});

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, notificationOptions),
      notifyClientsPromise,
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const targetPath = sanitizeTargetUrl(event.notification?.data?.targetUrl);
  const fullTargetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.postMessage({
              type: 'MINILOAD_NAVIGATE',
              url: targetPath,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      })
  );
});
