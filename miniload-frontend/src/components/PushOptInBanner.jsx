import React from 'react';
import { BellRing, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

export default function PushOptInBanner({ className = '' }) {
  const { user } = useAuth();
  const {
    isSupported,
    isEmbeddedFrame,
    permission,
    isSubscribed,
    subscribing,
    bannerDismissed,
    actionError,
    enableBrowserPush,
    dismissBanner,
  } = useNotifications();

  if (!user || bannerDismissed || isSubscribed) {
    return null;
  }

  // Hide when browser permanently doesn't support Push API
  if (!isSupported) {
    return null;
  }

  const isDriver = user.role === 'driver';
  const headline = isDriver
    ? 'Enable direct mobile alerts for new rides'
    : 'Get direct mobile alerts for driver & pickup updates';
  const subtext =
    permission === 'denied'
      ? 'Mobile notifications are blocked in browser settings. Allow notifications in site settings to receive lock-screen alerts.'
      : isEmbeddedFrame
      ? 'Live alerts are active here. Open MiniLoad in a browser tab or mobile home screen for direct lock-screen push alerts.'
      : isDriver
      ? 'Receive lock-screen ride requests with a loud distinct ringtone and vibration whenever a nearby customer books.'
      : 'Get lock-screen notifications with distinct sounds when your driver is assigned, arrives, and picks up your load.';

  return (
    <div
      className={`bg-white border border-black/10 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-brand-yellow/25 text-brand-black flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="font-display font-bold text-sm text-brand-black leading-snug">
            {headline}
          </p>
          <p className="text-xs text-muted mt-0.5 leading-snug">
            {actionError || subtext}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        {permission !== 'denied' && (
          <button
            type="button"
            disabled={subscribing}
            onClick={enableBrowserPush}
            className="inline-flex items-center gap-1.5 bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold text-xs px-3.5 py-2 rounded-xl transition whitespace-nowrap disabled:opacity-50"
          >
            {subscribing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <BellRing className="w-3.5 h-3.5" />
            )}
            Enable Alerts
          </button>
        )}

        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss notification prompt"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-muted hover:text-brand-black hover:bg-surface-alt transition"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
