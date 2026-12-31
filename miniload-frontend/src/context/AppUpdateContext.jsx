/* global __APP_BUILD_ID__ */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { apiFetch } from '../utils/errorMessages';

const CURRENT_BUILD_ID =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim()
    ? __APP_BUILD_ID__.trim()
    : 'dev';

const CHECK_INTERVAL_MS = 2 * 60 * 1000; // Every 2 minutes while visible

const AppUpdateContext = createContext(null);

export function AppUpdateProvider({ children }) {
  const [swWaiting, setSwWaiting] = useState(false);
  const [remoteBuildId, setRemoteBuildId] = useState(null);
  const [versionMismatch, setVersionMismatch] = useState(false);
  const [dismissedBuildKey, setDismissedBuildKey] = useState(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [checkStatus, setCheckStatus] = useState('idle'); // 'idle' | 'up-to-date' | 'update-available' | 'error'

  const swRegRef = useRef(null);
  const hasReloadedRef = useRef(false);
  const isCheckingRef = useRef(false);
  const hasSwWaitingRef = useRef(false);

  const markSwWaiting = useCallback((waiting) => {
    hasSwWaitingRef.current = Boolean(waiting);
    setSwWaiting(Boolean(waiting));
  }, []);

  const attachRegistrationListeners = useCallback(
    (reg) => {
      if (!reg) return;
      swRegRef.current = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        markSwWaiting(true);
      }

      const watchInstalling = (worker) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            markSwWaiting(true);
          }
        });
      };

      if (reg.installing) {
        watchInstalling(reg.installing);
      }

      if (!reg.__miniloadUpdateBound) {
        reg.__miniloadUpdateBound = true;
        reg.addEventListener('updatefound', () => {
          watchInstalling(reg.installing);
        });
      }
    },
    [markSwWaiting]
  );

  // Register (or attach to existing) Service Worker without forcing auto-reload
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }

    let cancelled = false;

    const initSw = async () => {
      try {
        let reg = await navigator.serviceWorker.getRegistration('/');
        if (!reg && import.meta.env.PROD) {
          reg = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
            updateViaCache: 'none',
          });
        }
        if (cancelled || !reg) return;
        attachRegistrationListeners(reg);
        reg.update().catch(() => {});
      } catch {
        // Non-fatal: version.json check still detects updates
      }
    };

    initSw();

    return () => {
      cancelled = true;
    };
  }, [attachRegistrationListeners]);

  const updateAvailable = Boolean(swWaiting || versionMismatch);
  const currentDismissKey = versionMismatch
    ? `build:${remoteBuildId || 'new'}`
    : swWaiting
    ? 'sw:waiting'
    : null;
  const showBanner = Boolean(
    updateAvailable && currentDismissKey && dismissedBuildKey !== currentDismissKey
  );

  const checkForUpdates = useCallback(
    async ({ manual = false } = {}) => {
      if (isCheckingRef.current || updating) return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (manual) setCheckStatus('error');
        return false;
      }

      isCheckingRef.current = true;
      if (manual) {
        setChecking(true);
        setCheckStatus('idle');
      }

      let foundUpdate = Boolean(hasSwWaitingRef.current || versionMismatch);
      let hadError = false;

      // 1. Ask active Service Worker to check sw.js for byte changes
      try {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          const reg =
            swRegRef.current || (await navigator.serviceWorker.getRegistration('/'));
          if (reg) {
            attachRegistrationListeners(reg);
            await reg.update();
            if (reg.waiting && navigator.serviceWorker.controller) {
              markSwWaiting(true);
              foundUpdate = true;
            }
          }
        }
      } catch {
        // Ignore SW update check failures in embedded/unsupported contexts
      }

      // 2. Compare live server buildId via uncached /version.json
      try {
        const res = await apiFetch(`/version.json?t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const serverBuildId =
            typeof data?.buildId === 'string' ? data.buildId.trim() : '';
          if (serverBuildId && serverBuildId !== CURRENT_BUILD_ID) {
            setRemoteBuildId(serverBuildId);
            setVersionMismatch(true);
            foundUpdate = true;
          }
        } else {
          hadError = true;
        }
      } catch {
        hadError = true;
      } finally {
        isCheckingRef.current = false;
        if (manual) {
          setChecking(false);
          if (foundUpdate) {
            setDismissedBuildKey(null);
            setCheckStatus('update-available');
          } else if (hadError) {
            setCheckStatus('error');
          } else {
            setCheckStatus('up-to-date');
          }
        }
      }

      return foundUpdate;
    },
    [attachRegistrationListeners, markSwWaiting, versionMismatch, updating]
  );

  // Check on startup (briefly delayed), focus, visibility return, reconnect, and interval
  useEffect(() => {
    const startupTimer = setTimeout(() => {
      checkForUpdates({ manual: false });
    }, 2500);

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdates({ manual: false });
      }
    }, CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates({ manual: false });
      }
    };

    const handleFocus = () => {
      checkForUpdates({ manual: false });
    };

    const handleOnline = () => {
      checkForUpdates({ manual: false });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdates]);

  const dismissBanner = useCallback(() => {
    if (currentDismissKey) {
      setDismissedBuildKey(currentDismissKey);
    }
  }, [currentDismissKey]);

  const applyUpdate = useCallback(async () => {
    if (updating) return;
    setUpdating(true);

    const doReload = () => {
      if (hasReloadedRef.current) return;
      hasReloadedRef.current = true;
      window.location.reload();
    };

    const handleControllerChange = () => {
      doReload();
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    try {
      // Clear stale runtime caches so fresh bundles & HTML load immediately
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheNames = await window.caches.keys().catch(() => []);
        await Promise.all(
          cacheNames
            .filter((name) => !name.includes('google-fonts') && !name.includes('gstatic-fonts'))
            .map((name) => window.caches.delete(name).catch(() => false))
        );
      }

      const reg =
        swRegRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration('/').catch(() => null)
          : null);

      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } else {
            doReload();
            return;
          }
        } else {
          doReload();
          return;
        }
      }
    } catch {
      doReload();
      return;
    }

    // Safety reload if controllerchange does not fire within 2.5s
    setTimeout(doReload, 2500);
  }, [updating]);

  const value = useMemo(
    () => ({
      updateAvailable,
      showBanner,
      checking,
      updating,
      checkStatus,
      currentBuildId: CURRENT_BUILD_ID,
      remoteBuildId,
      checkForUpdates,
      applyUpdate,
      dismissBanner,
    }),
    [
      updateAvailable,
      showBanner,
      checking,
      updating,
      checkStatus,
      remoteBuildId,
      checkForUpdates,
      applyUpdate,
      dismissBanner,
    ]
  );

  return (
    <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>
  );
}

export function useAppUpdate() {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    return {
      updateAvailable: false,
      showBanner: false,
      checking: false,
      updating: false,
      checkStatus: 'idle',
      currentBuildId: CURRENT_BUILD_ID,
      remoteBuildId: null,
      checkForUpdates: async () => false,
      applyUpdate: async () => {},
      dismissBanner: () => {},
    };
  }
  return ctx;
}
