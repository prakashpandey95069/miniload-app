import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link, Navigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { loginUser } from '../services/authService';
import { useAuth } from '../context/AuthContext';

const LAST_IDENTIFIER_KEY = 'miniload_last_login_id';

const getDashboardForRole = (role) => {
  if (role === 'admin') return '/dashboard/admin';
  if (role === 'driver') return '/dashboard/driver';
  return '/dashboard/user';
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useAuth();

  const registrationMessage = location.state?.registrationMessage || '';
  const initialEmail =
    location.state?.registeredEmail ||
    (() => {
      try {
        return localStorage.getItem(LAST_IDENTIFIER_KEY) || '';
      } catch {
        return '';
      }
    })();

  const [identifier, setIdentifier] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  if (user) {
    return <Navigate to={getDashboardForRole(user.role)} replace />;
  }

  const trimmedIdentifier = identifier.trim();
  const looksLikePhone =
    trimmedIdentifier.length > 0 &&
    !trimmedIdentifier.includes('@') &&
    /^[\d+\s()-]+$/.test(trimmedIdentifier);

  const handlePasswordKeyEvent = (e) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || cooldownSeconds > 0) return;

    setError('');

    if (!trimmedIdentifier || !password) {
      setError('Please enter your email or phone number and password.');
      return;
    }

    if (looksLikePhone && trimmedIdentifier.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid 10-digit mobile number or your registered email.');
      return;
    }

    setLoading(true);
    try {
      const data = await loginUser({
        identifier: trimmedIdentifier,
        password,
        rememberMe,
      });

      try {
        if (rememberMe) {
          localStorage.setItem(LAST_IDENTIFIER_KEY, trimmedIdentifier);
        } else {
          localStorage.removeItem(LAST_IDENTIFIER_KEY);
        }
      } catch {
        // Ignore storage errors in restricted browsing contexts
      }

      login(data.user, data.token);

      const redirectTarget = location.state?.from;
      const targetPath =
        typeof redirectTarget?.pathname === 'string' &&
        redirectTarget.pathname.startsWith('/') &&
        !redirectTarget.pathname.startsWith('//')
          ? redirectTarget.pathname
          : null;

      const canAccessTarget =
        targetPath &&
        ((data.user.role === 'customer' &&
          (targetPath === '/booking' ||
            targetPath.startsWith('/tracking/') ||
            targetPath === '/dashboard/user')) ||
          (data.user.role === 'driver' && targetPath === '/dashboard/driver') ||
          (data.user.role === 'admin' &&
            (targetPath === '/dashboard/admin' || targetPath.startsWith('/tracking/'))));

      if (canAccessTarget) {
        navigate(targetPath, {
          replace: true,
          state: redirectTarget.state,
        });
        return;
      }

      navigate(getDashboardForRole(data.user.role), { replace: true });
    } catch (err) {
      if (err.retryAfterSeconds && Number.isFinite(err.retryAfterSeconds)) {
        setCooldownSeconds(Math.max(1, Math.ceil(err.retryAfterSeconds)));
      }
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const formatCooldown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-surface font-body flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="bg-white rounded-3xl border border-black/10 shadow-xl shadow-black/5 p-6 sm:p-8">
          <div className="text-center mb-6">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black">
              Welcome back
            </h1>
            <p className="text-sm text-muted mt-1">
              Sign in with your registered email or mobile number
            </p>
          </div>

          {registrationMessage && (
            <div
              role="status"
              className="mb-5 rounded-2xl bg-success/10 border border-success/25 px-4 py-3 flex items-start gap-2.5 text-success text-xs font-medium"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{registrationMessage} Sign in below to get started.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Email or Phone Field */}
            <div>
              <label
                htmlFor="login-identifier"
                className="flex items-center justify-between text-sm font-semibold text-brand-black mb-1.5"
              >
                <span className="inline-flex items-center gap-1.5">
                  {looksLikePhone ? (
                    <Phone className="w-4 h-4 text-muted" aria-hidden="true" />
                  ) : (
                    <Mail className="w-4 h-4 text-muted" aria-hidden="true" />
                  )}
                  Email or Phone Number
                </span>
                {trimmedIdentifier && (
                  <span className="text-[11px] font-medium text-muted">
                    {looksLikePhone ? 'Mobile login' : 'Email login'}
                  </span>
                )}
              </label>
              <input
                id="login-identifier"
                type="text"
                name="identifier"
                autoComplete="username"
                placeholder="you@example.com or 9876543210"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (error) setError('');
                }}
                className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
              />
            </div>

            {/* Password Field with Visibility Toggle */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="login-password"
                  className="flex items-center gap-1.5 text-sm font-semibold text-brand-black"
                >
                  <Lock className="w-4 h-4 text-muted" aria-hidden="true" />
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  state={{ identifier: trimmedIdentifier }}
                  className="text-xs font-display font-bold text-brand-black hover:underline underline-offset-2"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  onKeyUp={handlePasswordKeyEvent}
                  onKeyDown={handlePasswordKeyEvent}
                  className="w-full bg-surface-alt rounded-xl pl-4 pr-11 py-3 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-brand-black hover:bg-black/5 transition focus-visible:outline-2 focus-visible:outline-brand-yellow"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {capsLockOn && (
                <p className="mt-1.5 text-xs font-medium text-amber-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Caps Lock is on</span>
                </p>
              )}
            </div>

            {/* Keep Me Signed In + Sign-in Help Trigger */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-brand-black cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-black/20 accent-brand-yellow cursor-pointer"
                />
                <span>Keep me signed in (7 days)</span>
              </label>

              <button
                type="button"
                onClick={() => setShowHelp((prev) => !prev)}
                aria-expanded={showHelp}
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand-black transition whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Need help?</span>
                {showHelp ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Expandable Account Help Note */}
            {showHelp && (
              <div className="rounded-2xl bg-surface-alt px-4 py-3 text-xs text-muted space-y-1.5 leading-relaxed">
                <p className="font-semibold text-brand-black">Having trouble signing in?</p>
                <p>
                  You can sign in with either your registered email address or your 10-digit
                  mobile number. Customers, drivers, and admins all use this same sign-in screen.
                </p>
                <p>
                  Forgot your password?{' '}
                  <Link
                    to="/forgot-password"
                    state={{ identifier: trimmedIdentifier }}
                    className="font-semibold text-brand-black underline underline-offset-2"
                  >
                    Reset it securely here
                  </Link>{' '}
                  using a 6-digit reset code or one of your Personal Backup Recovery Codes.
                </p>
              </div>
            )}

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-danger/10 border border-danger/20 px-4 py-3 flex items-start gap-2 text-danger text-xs font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p>{error}</p>
                  {cooldownSeconds > 0 && (
                    <p className="font-display font-bold tabular-nums">
                      Try again in {formatCooldown(cooldownSeconds)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Primary Submit Button */}
            <button
              type="submit"
              disabled={loading || cooldownSeconds > 0}
              className="w-full bg-brand-yellow hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed text-brand-black font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 transition text-sm"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {loading
                  ? 'Signing in...'
                  : cooldownSeconds > 0
                  ? `Locked (${formatCooldown(cooldownSeconds)})`
                  : 'Sign In'}
              </span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-black/8 flex flex-col items-center gap-2 text-center">
            <p className="text-sm text-muted">
              New to MiniLoad?{' '}
              <Link
                to="/register"
                className="text-brand-black font-display font-bold hover:underline underline-offset-2"
              >
                Create an account
              </Link>
            </p>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
              <span>Protected with encrypted passwords &amp; rate-limited sign-in</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}