/* MiniLoad Dedicated Web Push Service Worker */

self.addEventListener('install', () => {
  self.skipWaiting();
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
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'miniload-ride-update',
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

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || '/pwa-192x192.png',
      badge: data.badge || '/pwa-192x192.png',
      tag: data.tag || 'miniload-ride-update',
      renotify: true,
      data: {
        targetUrl: sanitizeTargetUrl(data.targetUrl),
        bookingId: data.bookingId || null,
        notificationId: data.notificationId || null,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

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
