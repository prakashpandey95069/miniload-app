import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  Send,
  SlidersHorizontal,
  Truck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

const getEventMeta = (eventType) => {
  switch (eventType) {
    case 'driver_assigned':
      return {
        icon: Truck,
        accent: 'border-l-success',
        iconClass: 'text-success bg-success/10',
      };
    case 'driver_arriving_pickup':
      return {
        icon: MapPin,
        accent: 'border-l-amber-500',
        iconClass: 'text-amber-700 bg-amber-500/15',
      };
    case 'goods_picked_up':
    case 'new_booking_nearby':
      return {
        icon: Package,
        accent: 'border-l-brand-yellow',
        iconClass: 'text-brand-black bg-brand-yellow/25',
      };
    case 'goods_delivered':
    case 'payment_verified':
    case 'upi_reference_shared':
      return {
        icon: CreditCard,
        accent: 'border-l-success',
        iconClass: 'text-success bg-success/10',
      };
    case 'booking_cancelled':
      return {
        icon: XCircle,
        accent: 'border-l-danger',
        iconClass: 'text-danger bg-danger/10',
      };
    default:
      return {
        icon: BellRing,
        accent: 'border-l-brand-black',
        iconClass: 'text-brand-black bg-surface-alt',
      };
  }
};

const formatRelativeTime = (isoString) => {
  if (!isoString) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const {
    notifications,
    unreadCount,
    loading,
    isSupported,
    isEmbeddedFrame,
    permission,
    isSubscribed,
    subscribing,
    sendingTest,
    actionMessage,
    actionError,
    enableBrowserPush,
    disableBrowserPush,
    sendTestAlert,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleItemClick = (item) => {
    if (!item.is_read) {
      markAsRead(item.id);
    }
    setOpen(false);
    if (item.target_url && item.target_url.startsWith('/')) {
      navigate(item.target_url);
    }
  };

  const pushStateLabel = !isSupported
    ? 'Live in-app mode'
    : isSubscribed
    ? 'Browser push active'
    : permission === 'denied'
    ? 'Browser push blocked'
    : isEmbeddedFrame
    ? 'In-app alerts active'
    : 'Browser push off';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : 'Open notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-black/10 bg-surface hover:bg-surface-alt text-brand-black transition focus:outline-none focus:ring-2 focus:ring-brand-yellow shrink-0"
      >
        {isSubscribed ? (
          <BellRing className="w-[18px] h-[18px]" aria-hidden="true" />
        ) : (
          <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        )}

        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-danger text-white text-[11px] font-display font-bold flex items-center justify-center tabular-nums leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[23rem] max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex flex-col bg-white border border-black/10 rounded-2xl shadow-2xl overflow-hidden z-[1200]"
        >
          {/* Header */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-2 border-b border-black/6">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-brand-black text-base">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="text-xs font-semibold text-muted tabular-nums">
                  ({unreadCount} unread)
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-black hover:underline underline-offset-2 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          {/* Browser Push Control Row */}
          <div className="px-4 py-3 bg-surface-alt/70 border-b border-black/6 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isSubscribed
                      ? 'bg-success'
                      : permission === 'denied'
                      ? 'bg-danger'
                      : 'bg-amber-500'
                  }`}
                />
                <span className="text-xs font-semibold text-brand-black truncate">
                  {pushStateLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isSupported && permission !== 'denied' && (
                  <button
                    type="button"
                    disabled={subscribing}
                    onClick={isSubscribed ? disableBrowserPush : enableBrowserPush}
                    className={`inline-flex items-center gap-1 text-xs font-display font-bold px-2.5 py-1.5 rounded-lg transition whitespace-nowrap disabled:opacity-50 ${
                      isSubscribed
                        ? 'bg-white border border-black/10 text-brand-black hover:bg-surface'
                        : 'bg-brand-yellow text-brand-black hover:brightness-95'
                    }`}
                  >
                    {subscribing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isSubscribed ? (
                      <BellOff className="w-3.5 h-3.5" />
                    ) : (
                      <BellRing className="w-3.5 h-3.5" />
                    )}
                    {isSubscribed ? 'Pause' : 'Enable'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={() => sendTestAlert('default')}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-black/10 text-brand-black hover:bg-surface transition whitespace-nowrap disabled:opacity-50"
                >
                  {sendingTest ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  Test
                </button>
              </div>
            </div>

            {actionMessage && (
              <p className="text-[11px] font-medium text-success flex items-center gap-1">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{actionMessage}</span>
              </p>
            )}

            {actionError && (
              <p className="text-[11px] font-medium text-danger leading-snug">
                {actionError}
              </p>
            )}
          </div>

          {/* Notification Feed */}
          <div className="flex-1 min-h-0 max-h-80 overflow-y-auto divide-y divide-black/6">
            {loading && notifications.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="flex items-start gap-3 animate-pulse">
                    <div className="w-8 h-8 rounded-lg bg-surface-alt shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 bg-surface-alt rounded w-2/3" />
                      <div className="h-3 bg-surface-alt rounded w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-5 py-9 text-center">
                <div className="w-10 h-10 rounded-xl bg-surface-alt text-muted mx-auto flex items-center justify-center mb-2.5">
                  <Bell className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="font-display font-bold text-sm text-brand-black">
                  No ride alerts yet
                </p>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  Updates for driver assignments, pickup arrival, handovers, and payments will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const meta = getEventMeta(item.event_type);
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 border-l-4 ${meta.accent} transition hover:bg-surface flex items-start gap-3 ${
                      item.is_read ? 'bg-white' : 'bg-brand-yellow/[0.06]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${meta.iconClass}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display font-bold text-xs text-brand-black leading-snug">
                          {item.title}
                        </p>
                        <span className="text-[11px] text-muted tabular-nums whitespace-nowrap shrink-0">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-0.5 leading-relaxed line-clamp-2">
                        {item.body}
                      </p>
                    </div>

                    {!item.is_read && (
                      <span
                        className="w-2 h-2 rounded-full bg-brand-black mt-2 shrink-0"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer link to Profile & Category Settings */}
          <div className="px-4 py-2.5 bg-surface border-t border-black/6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                if (user?.role === 'driver') {
                  navigate('/dashboard/driver');
                  setTimeout(() => {
                    document
                      .getElementById('notification-settings')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }, 100);
                } else {
                  navigate('/dashboard/user?tab=profile');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-brand-black hover:underline underline-offset-2"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              Notification category settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
