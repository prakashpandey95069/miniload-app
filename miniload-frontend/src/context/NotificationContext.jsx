import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { connectSocket } from '../services/socket';
import {
  fetchVapidPublicKey,
  fetchNotifications,
  savePushSubscription,
  removePushSubscription,
  markNotificationReadApi,
  markAllNotificationsReadApi,
  sendTestNotificationApi,
  fetchNotificationPreferences,
  updateNotificationPreferencesApi,
  urlBase64ToUint8Array,
} from '../services/notificationService';
import {
  getSoundAlertsEnabled,
  setSoundAlertsEnabled,
  unlockNotificationAudio,
  playNotificationAlert,
} from '../utils/notificationSounds';

const NotificationContext = createContext(null);

const DEFAULT_PREFERENCES = {
  driver_assigned: true,
  driver_arriving: true,
  delivery_progress: true,
  cancellations: true,
  payments: true,
  nearby_loads: true,
};

const BANNER_DISMISSED_KEY = 'miniload_push_banner_dismissed';
const TOAST_DURATION_MS = 6000;
const MAX_VISIBLE_TOASTS = 3;

const detectPushSupport = () => {
  if (typeof window === 'undefined') return false;
  return (
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    window.isSecureContext
  );
};

const detectEmbeddedFrame = () => {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [savingPreferenceKey, setSavingPreferenceKey] = useState(null);
  const [preferenceFeedback, setPreferenceFeedback] = useState('');
  const [preferenceError, setPreferenceError] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [soundEnabled, setSoundEnabled] = useState(() => getSoundAlertsEnabled());

  const isSupported = useMemo(() => detectPushSupport(), []);
  const isEmbeddedFrame = useMemo(() => detectEmbeddedFrame(), []);
  const registrationRef = useRef(null);
  const toastTimersRef = useRef(new Map());
  const playedSoundIdsRef = useRef(new Set());

  const triggerDeduplicatedSound = useCallback((notificationId, eventType) => {
    const key = notificationId ? `id-${notificationId}` : `${eventType}-${Math.floor(Date.now() / 1500)}`;
    if (playedSoundIdsRef.current.has(key)) return;
    playedSoundIdsRef.current.add(key);
    if (playedSoundIdsRef.current.size > 100) {
      const oldest = playedSoundIdsRef.current.values().next().value;
      playedSoundIdsRef.current.delete(oldest);
    }
    void playNotificationAlert(eventType);
  }, []);

  const toggleSoundAlerts = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setSoundAlertsEnabled(next);
      if (next) {
        unlockNotificationAudio();
        void playNotificationAlert('driver_assigned', { force: true });
      }
      return next;
    });
  }, []);

  // Unlock HTMLAudio & WebAudio on first user gesture for mobile background ride rings
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const unlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const clearToastTimer = useCallback((toastId) => {
    const timer = toastTimersRef.current.get(toastId);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(toastId);
    }
  }, []);

  const dismissToast = useCallback(
    (toastId) => {
      clearToastTimer(toastId);
      setToasts((prev) => prev.filter((t) => t.toastId !== toastId));
    },
    [clearToastTimer]
  );

  const scheduleToastRemoval = useCallback(
    (toastId) => {
      clearToastTimer(toastId);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(toastId);
        setToasts((prev) => prev.filter((t) => t.toastId !== toastId));
      }, TOAST_DURATION_MS);
      toastTimersRef.current.set(toastId, timer);
    },
    [clearToastTimer]
  );

  const pauseToast = useCallback(
    (toastId) => {
      clearToastTimer(toastId);
    },
    [clearToastTimer]
  );

  const resumeToast = useCallback(
    (toastId) => {
      scheduleToastRemoval(toastId);
    },
    [scheduleToastRemoval]
  );

  const enqueueToast = useCallback(
    (notification) => {
      const toastId = `toast-${notification.id}-${Date.now()}`;
      setToasts((prev) => {
        const alreadyShown = prev.some((t) => t.id === notification.id);
        if (alreadyShown) return prev;
        const next = [{ ...notification, toastId }, ...prev];
        const trimmed = next.slice(0, MAX_VISIBLE_TOASTS);
        const removed = next.slice(MAX_VISIBLE_TOASTS);
        removed.forEach((item) => clearToastTimer(item.toastId));
        return trimmed;
      });
      scheduleToastRemoval(toastId);
    },
    [clearToastTimer, scheduleToastRemoval]
  );

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await fetchNotifications(30);
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch {
      // Fail quietly so navbar never breaks if server is temporarily restarting
    } finally {
      setLoading(false);
    }
  }, [user]);

  const refreshPreferences = useCallback(async () => {
    if (!user) return;
    setPreferencesLoading(true);
    try {
      const data = await fetchNotificationPreferences();
      if (data?.preferences) {
        setPreferences({ ...DEFAULT_PREFERENCES, ...data.preferences });
      }
    } catch {
      // Keep default preferences on transient load failure
    } finally {
      setPreferencesLoading(false);
    }
  }, [user]);

  const ensureServiceWorker = useCallback(async () => {
    if (!isSupported) return null;
    if (registrationRef.current) {
      return registrationRef.current;
    }

    let reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) {
      reg = await navigator.serviceWorker.register('/push-sw.js', {
        scope: '/',
      });
    } else {
      reg.update().catch(() => {});
    }
    await navigator.serviceWorker.ready;
    registrationRef.current = reg;
    return reg;
  }, [isSupported]);

  // Display notification directly on the OS / mobile screen instead of an in-app toast.
  // Uses the same deterministic tag as backend Web Push so the OS deduplicates automatically.
  const showNativeOsNotification = useCallback(
    async (incoming) => {
      if (
        !incoming ||
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        window.Notification.permission !== 'granted'
      ) {
        return false;
      }

      const tag =
        incoming.tag ||
        (incoming.booking_id
          ? `miniload-booking-${incoming.booking_id}-${incoming.event_type}`
          : `miniload-${incoming.event_type}-${incoming.id}`);

      const options = {
        body: incoming.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag,
        renotify: true,
        silent: false,
        requireInteraction: Boolean(incoming.require_interaction),
        vibrate: Array.isArray(incoming.vibrate) ? incoming.vibrate : [200, 100, 200],
        sound: incoming.sound_url || undefined,
        actions: Array.isArray(incoming.actions) ? incoming.actions : undefined,
        data: {
          targetUrl: incoming.target_url || '/',
          bookingId: incoming.booking_id || null,
          notificationId: incoming.id || null,
          eventType: incoming.event_type || null,
          soundEventType: incoming.sound_event_type || incoming.event_type || null,
        },
      };

      try {
        const reg = registrationRef.current || (await ensureServiceWorker());
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(incoming.title, options);
          return true;
        }
      } catch {
        // Fallback to Window Notification API below
      }

      try {
        if (!isEmbeddedFrame) {
          const notif = new window.Notification(incoming.title, options);
          notif.onclick = () => {
            window.focus();
            if (incoming.target_url && incoming.target_url.startsWith('/')) {
              navigate(incoming.target_url);
            }
            notif.close();
          };
          return true;
        }
      } catch {
        // Browser blocked direct Notification constructor
      }

      return false;
    },
    [ensureServiceWorker, isEmbeddedFrame, navigate]
  );

  // Listen for deep-link navigation & sound trigger messages from the Push Service Worker
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }

    const handleSwMessage = (event) => {
      if (
        event.data?.type === 'MINILOAD_NAVIGATE' &&
        typeof event.data.url === 'string' &&
        event.data.url.startsWith('/') &&
        !event.data.url.startsWith('//')
      ) {
        navigate(event.data.url);
      } else if (event.data?.type === 'MINILOAD_PUSH_RECEIVED') {
        const evtType = event.data.soundEventType || event.data.eventType || 'system_test';
        triggerDeduplicatedSound(event.data.notificationId, evtType);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [navigate, triggerDeduplicatedSound]);

  // Sync inbox, Service Worker state, and real-time Socket.IO listener for logged-in user
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setToasts([]);
      setIsSubscribed(false);
      setActionMessage('');
      setActionError('');
      setPreferences(DEFAULT_PREFERENCES);
      setPreferenceFeedback('');
      setPreferenceError('');
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
      return undefined;
    }

    refreshNotifications();
    refreshPreferences();

    let cancelled = false;
    const syncExistingPushSubscription = async () => {
      if (!isSupported) {
        setPermission('unsupported');
        setIsSubscribed(false);
        return;
      }

      const currentPerm = window.Notification.permission;
      setPermission(currentPerm);

      if (currentPerm !== 'granted') {
        setIsSubscribed(false);
        return;
      }

      try {
        const reg = await ensureServiceWorker();
        if (!reg || cancelled) return;
        const existingSub = await reg.pushManager.getSubscription();
        if (existingSub && !cancelled) {
          setIsSubscribed(true);
          await savePushSubscription(existingSub.toJSON()).catch(() => {});
        } else if (!cancelled) {
          setIsSubscribed(false);
        }
      } catch {
        if (!cancelled) {
          setIsSubscribed(false);
        }
      }
    };

    syncExistingPushSubscription();

    const socket = connectSocket();
    const handleIncomingNotification = (incoming) => {
      if (!incoming) return;
      setNotifications((prev) => {
        if (prev.some((item) => item.id === incoming.id)) {
          return prev;
        }
        return [incoming, ...prev].slice(0, 50);
      });

      const soundEventType = incoming.sound_event_type || incoming.event_type;
      triggerDeduplicatedSound(incoming.id, soundEventType);

      // Mobile-screen-first delivery: send straight to OS notification shade when granted.
      // Only fall back to in-app toast if native OS notifications are unavailable/denied.
      void showNativeOsNotification(incoming).then((shownOnOs) => {
        if (!shownOnOs) {
          enqueueToast(incoming);
        }
      });
    };

    if (socket) {
      socket.on('notification:received', handleIncomingNotification);
    }

    return () => {
      cancelled = true;
      if (socket) {
        socket.off('notification:received', handleIncomingNotification);
      }
    };
  }, [
    user,
    isSupported,
    ensureServiceWorker,
    refreshNotifications,
    refreshPreferences,
    enqueueToast,
    showNativeOsNotification,
    triggerDeduplicatedSound,
  ]);

  const enableBrowserPush = useCallback(async () => {
    setActionMessage('');
    setActionError('');

    if (!isSupported) {
      setActionError(
        'This browser does not support background Web Push. Live in-app alerts remain active.'
      );
      return false;
    }

    setSubscribing(true);
    try {
      const requestedPermission = await window.Notification.requestPermission();
      setPermission(requestedPermission);

      if (requestedPermission !== 'granted') {
        setIsSubscribed(false);
        setActionError(
          isEmbeddedFrame
            ? 'Embedded preview frames restrict native OS alerts. Open MiniLoad in a standalone tab for OS push, or rely on live in-app alerts here.'
            : 'Browser notifications were blocked. Allow notifications in site settings anytime—live in-app alerts stay active.'
        );
        return false;
      }

      const reg = await ensureServiceWorker();
      if (!reg) {
        throw new Error('Could not register push service worker.');
      }

      const { publicKey } = await fetchVapidPublicKey();
      if (!publicKey) {
        throw new Error('Push service key unavailable.');
      }

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      await savePushSubscription(subscription.toJSON());
      setIsSubscribed(true);
      unlockNotificationAudio();
      setActionMessage('Direct mobile push alerts enabled for this device.');
      void showNativeOsNotification({
        id: `welcome-${Date.now()}`,
        event_type: 'driver_assigned',
        title: 'MiniLoad Mobile Alerts Active',
        body: 'New ride requests and pickup alerts will now appear directly on your mobile screen.',
        target_url: '/',
        sound_url: '/sounds/driver-assigned.wav',
        vibrate: [200, 100, 200],
        tag: 'miniload-push-enabled',
      });
      return true;
    } catch (error) {
      setIsSubscribed(false);
      setActionError(
        isEmbeddedFrame
          ? 'Browser push is restricted inside preview frames. Live in-app notifications are active and will alert you instantly.'
          : error.message || 'Could not enable browser push alerts.'
      );
      return false;
    } finally {
      setSubscribing(false);
    }
  }, [ensureServiceWorker, isEmbeddedFrame, isSupported]);

  const disableBrowserPush = useCallback(async () => {
    setActionMessage('');
    setActionError('');
    setSubscribing(true);

    try {
      if (isSupported) {
        const reg = registrationRef.current || (await navigator.serviceWorker.getRegistration('/'));
        const existingSub = reg ? await reg.pushManager.getSubscription() : null;
        if (existingSub) {
          const endpoint = existingSub.endpoint;
          await removePushSubscription(endpoint).catch(() => {});
          await existingSub.unsubscribe();
        }
      }
      setIsSubscribed(false);
      setActionMessage('Browser push paused for this device. In-app alerts remain on.');
    } catch (error) {
      setActionError(error.message || 'Unable to pause browser push.');
    } finally {
      setSubscribing(false);
    }
  }, [isSupported]);

  const sendTestAlert = useCallback(
    async (testType = 'default') => {
      setActionMessage('');
      setActionError('');
      setSendingTest(true);
      unlockNotificationAudio();
      const safeType = typeof testType === 'string' ? testType : 'default';
      try {
        const result = await sendTestNotificationApi(safeType);
        setActionMessage(result.message || 'Test alert sent.');
        if (result.notification) {
          setNotifications((prev) => {
            if (prev.some((n) => n.id === result.notification.id)) return prev;
            return [result.notification, ...prev].slice(0, 50);
          });
          const soundEventType =
            result.notification.sound_event_type || result.notification.event_type;
          triggerDeduplicatedSound(result.notification.id, soundEventType);
          const shownOnOs = await showNativeOsNotification(result.notification);
          if (!shownOnOs) {
            enqueueToast(result.notification);
          }
        }
      } catch (error) {
        setActionError(error.message || 'Could not send test alert.');
      } finally {
        setSendingTest(false);
      }
    },
    [enqueueToast, showNativeOsNotification, triggerDeduplicatedSound]
  );

  const markAsRead = useCallback(async (notificationId) => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId ? { ...item, is_read: true } : item
      )
    );
    try {
      await markNotificationReadApi(notificationId);
    } catch {
      // Optimistic state kept
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    try {
      await markAllNotificationsReadApi();
    } catch {
      // Optimistic state kept
    }
  }, []);

  const updatePreferences = useCallback(async (updates, activeKey = 'all') => {
    setPreferenceError('');
    setPreferenceFeedback('');
    setSavingPreferenceKey(activeKey);

    let previousSnapshot = null;
    setPreferences((prev) => {
      previousSnapshot = prev;
      return { ...prev, ...updates };
    });

    try {
      const data = await updateNotificationPreferencesApi(updates);
      if (data?.preferences) {
        setPreferences({ ...DEFAULT_PREFERENCES, ...data.preferences });
      }
      setPreferenceFeedback('Saved');
      return true;
    } catch (error) {
      if (previousSnapshot) {
        setPreferences(previousSnapshot);
      }
      setPreferenceError(error.message || 'Could not save notification preference.');
      return false;
    } finally {
      setSavingPreferenceKey(null);
    }
  }, []);

  const togglePreference = useCallback(
    async (key) => {
      const nextVal = !preferences[key];
      return updatePreferences({ [key]: nextVal }, key);
    },
    [preferences, updatePreferences]
  );

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      toasts,
      isSupported,
      isEmbeddedFrame,
      permission,
      isSubscribed,
      subscribing,
      sendingTest,
      actionMessage,
      actionError,
      preferences,
      preferencesLoading,
      savingPreferenceKey,
      preferenceFeedback,
      preferenceError,
      bannerDismissed,
      soundEnabled,
      enableBrowserPush,
      disableBrowserPush,
      sendTestAlert,
      toggleSoundAlerts,
      markAsRead,
      markAllAsRead,
      togglePreference,
      updatePreferences,
      dismissToast,
      pauseToast,
      resumeToast,
      dismissBanner,
      refreshNotifications,
    }),
    [
      notifications,
      unreadCount,
      loading,
      toasts,
      isSupported,
      isEmbeddedFrame,
      permission,
      isSubscribed,
      subscribing,
      sendingTest,
      actionMessage,
      actionError,
      preferences,
      preferencesLoading,
      savingPreferenceKey,
      preferenceFeedback,
      preferenceError,
      bannerDismissed,
      soundEnabled,
      enableBrowserPush,
      disableBrowserPush,
      sendTestAlert,
      toggleSoundAlerts,
      markAsRead,
      markAllAsRead,
      togglePreference,
      updatePreferences,
      dismissToast,
      pauseToast,
      resumeToast,
      dismissBanner,
      refreshNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
