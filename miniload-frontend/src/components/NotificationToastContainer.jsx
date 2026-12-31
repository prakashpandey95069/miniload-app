import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  CreditCard,
  MapPin,
  Package,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

const getToastStyle = (eventType) => {
  switch (eventType) {
    case 'driver_assigned':
      return {
        icon: Truck,
        border: 'border-l-success',
        iconClass: 'bg-success/10 text-success',
      };
    case 'driver_arriving_pickup':
      return {
        icon: MapPin,
        border: 'border-l-amber-500',
        iconClass: 'bg-amber-500/15 text-amber-700',
      };
    case 'goods_picked_up':
    case 'new_booking_nearby':
      return {
        icon: Package,
        border: 'border-l-brand-yellow',
        iconClass: 'bg-brand-yellow/25 text-brand-black',
      };
    case 'goods_delivered':
    case 'payment_verified':
    case 'upi_reference_shared':
      return {
        icon: CreditCard,
        border: 'border-l-success',
        iconClass: 'bg-success/10 text-success',
      };
    case 'booking_cancelled':
      return {
        icon: XCircle,
        border: 'border-l-danger',
        iconClass: 'bg-danger/10 text-danger',
      };
    default:
      return {
        icon: BellRing,
        border: 'border-l-brand-black',
        iconClass: 'bg-surface-alt text-brand-black',
      };
  }
};

export default function NotificationToastContainer() {
  const navigate = useNavigate();
  const {
    toasts,
    dismissToast,
    pauseToast,
    resumeToast,
    markAsRead,
  } = useNotifications();

  if (!toasts.length) return null;

  const handleOpen = (toast) => {
    markAsRead(toast.id);
    dismissToast(toast.toastId);
    if (toast.target_url && toast.target_url.startsWith('/')) {
      navigate(toast.target_url);
    }
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-4 z-[1300] sm:w-[22rem] space-y-2.5 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = getToastStyle(toast.event_type);
        const Icon = style.icon;
        return (
          <div
            key={toast.toastId}
            role="status"
            onMouseEnter={() => pauseToast(toast.toastId)}
            onMouseLeave={() => resumeToast(toast.toastId)}
            className={`pointer-events-auto bg-white border border-black/10 border-l-4 ${style.border} rounded-2xl shadow-lg p-3.5 flex items-start gap-3 transition`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${style.iconClass}`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-xs text-brand-black leading-snug">
                {toast.title}
              </p>
              <p className="text-xs text-muted mt-0.5 leading-snug line-clamp-2">
                {toast.body}
              </p>

              {toast.target_url && toast.target_url !== '/' && (
                <button
                  type="button"
                  onClick={() => handleOpen(toast)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-display font-bold text-brand-black hover:underline underline-offset-2"
                >
                  View details <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.toastId)}
              aria-label="Dismiss notification"
              className="text-muted hover:text-brand-black w-9 h-9 -mr-1 -mt-1 flex items-center justify-center rounded-lg hover:bg-surface-alt transition shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
