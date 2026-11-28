import React, { useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Moon,
  Package,
  Phone,
  Send,
  Sun,
  Truck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import { changePassword } from '../services/authService';

const CUSTOMER_CATEGORIES = [
  {
    key: 'driver_assigned',
    title: 'Driver assigned',
    description: 'Alert when a verified mini-truck driver accepts your booking.',
    icon: Truck,
    iconClass: 'text-success bg-success/10',
  },
  {
    key: 'driver_arriving',
    title: 'Driver arriving near pickup',
    description: 'Automatic proximity alert when your driver is within 300m of pickup.',
    icon: MapPin,
    iconClass: 'text-amber-700 bg-amber-500/15',
  },
  {
    key: 'delivery_progress',
    title: 'Pickup & delivery progress',
    description: 'Updates when cargo is picked up and when your shipment is delivered.',
    icon: Package,
    iconClass: 'text-brand-black bg-brand-yellow/25',
  },
  {
    key: 'cancellations',
    title: 'Booking cancellations',
    description: 'Immediate notice if a pending or active booking is cancelled.',
    icon: XCircle,
    iconClass: 'text-danger bg-danger/10',
  },
  {
    key: 'payments',
    title: 'Payments & receipts',
    description: 'Online payment verifications and driver-confirmed cash or UPI receipts.',
    icon: CreditCard,
    iconClass: 'text-success bg-success/10',
  },
];

const DRIVER_CATEGORIES = [
  {
    key: 'nearby_loads',
    title: 'New nearby load requests',
    description: 'Instant alerts when customers post cargo requests near your location.',
    icon: Package,
    iconClass: 'text-brand-black bg-brand-yellow/25',
  },
  {
    key: 'cancellations',
    title: 'Booking cancellations',
    description: 'Alert if a customer cancels an assigned booking so you can take a new trip.',
    icon: XCircle,
    iconClass: 'text-danger bg-danger/10',
  },
  {
    key: 'payments',
    title: 'Payments & UPI references',
    description: 'Alerts for verified online payments and customer-submitted UPI UTR IDs.',
    icon: CreditCard,
    iconClass: 'text-success bg-success/10',
  },
];

const getInitials = (name) => {
  if (!name) return 'ML';
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
};

export default function ProfileNotificationSettings() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    preferences,
    preferencesLoading,
    savingPreferenceKey,
    preferenceFeedback,
    preferenceError,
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
    togglePreference,
    updatePreferences,
  } = useNotifications();

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  if (!user) return null;

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError('Please fill out all password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      setPwSuccess(res?.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
    } catch (err) {
      setPwError(err.message || 'Failed to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const isDriver = user.role === 'driver';
  const categories = isDriver ? DRIVER_CATEGORIES : CUSTOMER_CATEGORIES;
  const enabledCount = categories.filter((c) => preferences[c.key]).length;
  const allEnabled = enabledCount === categories.length;

  const handleToggleAll = () => {
    const targetValue = !allEnabled;
    const bulkUpdate = {};
    categories.forEach((cat) => {
      bulkUpdate[cat.key] = targetValue;
    });
    updatePreferences(bulkUpdate, 'all');
  };

  const roleLabel =
    user.role === 'driver'
      ? 'Driver Partner'
      : user.role === 'admin'
      ? 'Administrator'
      : 'Customer Account';

  const deviceStatusText = !isSupported
    ? 'Live in-app alerts only'
    : isSubscribed
    ? 'Browser push active on this device'
    : permission === 'denied'
    ? 'Blocked in browser settings (in-app alerts active)'
    : isEmbeddedFrame
    ? 'In-app alerts active (open standalone tab for OS push)'
    : 'Browser push paused on this device';

  return (
    <section
      id="notification-settings"
      aria-label="User Profile and Notification Settings"
      className="bg-white rounded-2xl border border-black/10 overflow-hidden"
    >
      {/* Profile Summary Header */}
      <div className="p-5 sm:p-6 border-b border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-brand-black text-brand-yellow font-display font-extrabold text-base flex items-center justify-center shrink-0">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display font-extrabold text-lg text-brand-black truncate">
                {user.name}
              </h2>
              <span className="text-xs font-semibold text-muted">
                • {roleLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-muted">
              {user.email && (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {user.email}
                </span>
              )}
              {user.phone && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {user.phone}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          {isSupported && permission !== 'denied' && (
            <button
              type="button"
              disabled={subscribing}
              onClick={isSubscribed ? disableBrowserPush : enableBrowserPush}
              className={`inline-flex items-center gap-1.5 text-xs font-display font-bold px-3.5 py-2 rounded-xl transition whitespace-nowrap disabled:opacity-50 ${
                isSubscribed
                  ? 'bg-surface-alt hover:bg-black/10 text-brand-black'
                  : 'bg-brand-yellow hover:brightness-95 text-brand-black'
              }`}
            >
              {subscribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSubscribed ? (
                <BellOff className="w-3.5 h-3.5" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              {isSubscribed ? 'Pause Push' : 'Enable Push'}
            </button>
          )}

          <button
            type="button"
            disabled={sendingTest}
            onClick={sendTestAlert}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-black/10 bg-white hover:bg-surface text-brand-black transition whitespace-nowrap disabled:opacity-50"
          >
            {sendingTest ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Test Alert
          </button>
        </div>
      </div>

      {/* Browser Channel Status Bar */}
      <div className="px-5 sm:px-6 py-3 bg-surface-alt/65 border-b border-black/6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-brand-black">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSubscribed
                ? 'bg-success'
                : permission === 'denied'
                ? 'bg-danger'
                : 'bg-amber-500'
            }`}
          />
          <span>{deviceStatusText}</span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {actionMessage && (
            <span className="font-semibold text-success inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> {actionMessage}
            </span>
          )}
          {actionError && <span className="font-medium text-danger">{actionError}</span>}
        </div>
      </div>

      {/* Appearance Theme Toggle */}
      <div className="px-5 sm:px-6 py-4 border-b border-black/8 flex items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-brand-yellow/25 text-brand-black">
            {isDark ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p
              id="pref-label-dark-mode"
              className="font-display font-bold text-sm text-brand-black leading-snug"
            >
              Dark Mode Theme
            </p>
            <p className="text-xs text-muted mt-0.5 leading-snug">
              High-contrast dark interface tailored for night dispatching and low-glare reading.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-labelledby="pref-label-dark-mode"
          onClick={toggleTheme}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2 dark:focus:ring-offset-[#14161D] ${
            isDark
              ? 'bg-brand-black border-brand-black dark:bg-brand-yellow/25 dark:border-brand-yellow'
              : 'bg-surface-alt border-black/15 dark:bg-surface-alt dark:border-white/25'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full transition-transform ${
              isDark
                ? 'translate-x-5 bg-brand-yellow'
                : 'translate-x-1 bg-white border border-black/15 dark:bg-white/85 dark:border-transparent'
            }`}
          />
        </button>
      </div>

      {/* Notification Categories Header */}
      <div className="px-5 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-sm text-brand-black">
            Push Notification Categories
          </h3>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {enabledCount} of {categories.length} categories enabled
          </p>
        </div>

        <div className="flex items-center gap-3">
          {preferenceFeedback && !savingPreferenceKey && (
            <span className="text-xs font-semibold text-success inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> {preferenceFeedback}
            </span>
          )}
          <button
            type="button"
            disabled={preferencesLoading || savingPreferenceKey !== null}
            onClick={handleToggleAll}
            className="text-xs font-display font-bold text-brand-black hover:underline underline-offset-2 whitespace-nowrap disabled:opacity-50"
          >
            {allEnabled ? 'Mute all' : 'Enable all'}
          </button>
        </div>
      </div>

      {preferenceError && (
        <div className="mx-5 sm:mx-6 mb-3 px-3.5 py-2.5 rounded-xl bg-danger/10 text-danger text-xs font-medium">
          {preferenceError}
        </div>
      )}

      {/* Category Toggle Rows */}
      <div className="divide-y divide-black/6 px-5 sm:px-6 pb-3">
        {preferencesLoading
          ? categories.map((cat) => (
              <div
                key={cat.key}
                className="py-3.5 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-surface-alt shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 bg-surface-alt rounded w-36" />
                    <div className="h-3 bg-surface-alt rounded w-64 max-w-full" />
                  </div>
                </div>
                <div className="w-11 h-6 rounded-full bg-surface-alt shrink-0" />
              </div>
            ))
          : categories.map((cat) => {
              const Icon = cat.icon;
              const isEnabled = Boolean(preferences[cat.key]);
              const isBusy =
                savingPreferenceKey === cat.key || savingPreferenceKey === 'all';

              return (
                <div
                  key={cat.key}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${cat.iconClass}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p
                        id={`pref-label-${cat.key}`}
                        className="font-display font-bold text-sm text-brand-black leading-snug"
                      >
                        {cat.title}
                      </p>
                      <p className="text-xs text-muted mt-0.5 leading-snug">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    aria-labelledby={`pref-label-${cat.key}`}
                    disabled={isBusy}
                    onClick={() => togglePreference(cat.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2 dark:focus:ring-offset-[#14161D] disabled:opacity-60 ${
                      isEnabled
                        ? 'bg-brand-black border-brand-black dark:bg-brand-yellow/25 dark:border-brand-yellow'
                        : 'bg-surface-alt border-black/15 dark:bg-surface-alt dark:border-white/25'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full transition-transform ${
                        isEnabled
                          ? 'translate-x-5 bg-brand-yellow'
                          : 'translate-x-1 bg-white border border-black/15 dark:bg-white/85 dark:border-transparent'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
      </div>
      {/* Account Security: Change Password */}
      <div className="px-5 sm:px-6 py-4 border-t border-black/8 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-surface-alt text-brand-black">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-brand-black leading-snug">
                Account Password
              </p>
              <p className="text-xs text-muted mt-0.5 leading-snug">
                Update your sign-in password anytime to keep your account secure.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowPasswordForm((prev) => !prev);
              setPwError('');
              setPwSuccess('');
            }}
            className="px-3.5 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/10 rounded-xl transition whitespace-nowrap shrink-0"
          >
            {showPasswordForm ? 'Cancel' : 'Change Password'}
          </button>
        </div>

        {pwSuccess && !showPasswordForm && (
          <p className="text-xs font-semibold text-success inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> {pwSuccess}
          </p>
        )}

        {showPasswordForm && (
          <form onSubmit={handlePasswordUpdate} className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
              />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="New password (6+ chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
              />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
              />
            </div>

            {pwError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {pwError}
              </p>
            )}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-black"
              >
                {showPasswords ? (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{showPasswords ? 'Hide passwords' : 'Show passwords'}</span>
              </button>

              <button
                type="submit"
                disabled={pwSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold bg-brand-yellow hover:brightness-95 text-brand-black rounded-xl disabled:opacity-50"
              >
                {pwSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{pwSaving ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
