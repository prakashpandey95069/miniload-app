import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  requestPasswordReset,
  resetPassword,
} from '../services/authService';

const checkPasswordRules = (pw) => ({
  minLength: pw.length >= 8,
  hasLetter: /[A-Za-z]/.test(pw),
  hasNumber: /\d/.test(pw),
});

export default function ForgotPassword() {
  const navigate = useNavigate();
  const location = useLocation();

  const [method, setMethod] = useState('otp'); // 'otp' | 'recovery_code'
  const [step, setStep] = useState(1); // For OTP: 1 = request code, 2 = enter code + new password

  const [identifier, setIdentifier] = useState(
    location.state?.identifier || ''
  );
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const rules = checkPasswordRules(newPassword);
  const passwordValid = rules.minLength && rules.hasLetter && rules.hasNumber;

  const handleRequestCode = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setInfoMessage('');

    const trimmed = identifier.trim();
    if (!trimmed || trimmed.length < 5) {
      setError('Please enter your registered email address or mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordReset({ identifier: trimmed });
      setInfoMessage(
        res?.message ||
          'If an account matches those details, a 6-digit reset code has been sent.'
      );
      setEmailConfigured(res?.emailDeliveryConfigured !== false);
      setStep(2);
      setResendCooldown(60);
    } catch (err) {
      setError(err.message || 'Unable to process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    const trimmedIdentifier = identifier.trim();
    const trimmedCode = code.trim();

    if (!trimmedIdentifier) {
      setError('Please enter your registered email address or mobile number.');
      return;
    }

    if (method === 'otp' && !/^\d{6}$/.test(trimmedCode.replace(/\D/g, ''))) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    if (method === 'recovery_code' && trimmedCode.replace(/[^A-Za-z0-9]/g, '').length < 8) {
      setError('Please enter a valid backup recovery code (e.g. ML-ABCD-1234).');
      return;
    }

    if (!passwordValid) {
      setError('Password must be at least 8 characters with at least one letter and one number.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await resetPassword({
        identifier: trimmedIdentifier,
        resetMethod: method,
        code: trimmedCode,
        newPassword,
      });

      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: trimmedIdentifier,
          registrationMessage:
            res?.message ||
            'Password reset successfully. Sign in with your new password.',
        },
      });
    } catch (err) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-surface font-body flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-muted hover:text-brand-black transition"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Sign In
        </Link>

        <div className="bg-white rounded-3xl border border-black/10 dark:border-white/12 shadow-xl shadow-black/5 p-6 sm:p-8">
          <div className="text-center mb-5">
            <h1 className="font-display font-extrabold text-2xl text-brand-black">
              Reset your password
            </h1>
            <p className="text-sm text-muted mt-1">
              Recover your account securely and sign out all older sessions
            </p>
          </div>

          {/* Method Switcher */}
          <div
            role="tablist"
            aria-label="Password recovery method"
            className="grid grid-cols-2 gap-1.5 p-1 bg-surface-alt rounded-2xl mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={method === 'otp'}
              onClick={() => {
                setMethod('otp');
                setError('');
                setCode('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer ${
                method === 'otp'
                  ? 'bg-white text-brand-black shadow-sm'
                  : 'text-muted hover:text-brand-black'
              }`}
            >
              6-Digit Reset Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'recovery_code'}
              onClick={() => {
                setMethod('recovery_code');
                setError('');
                setInfoMessage('');
                setCode('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer ${
                method === 'recovery_code'
                  ? 'bg-white text-brand-black shadow-sm'
                  : 'text-muted hover:text-brand-black'
              }`}
            >
              Backup Recovery Code
            </button>
          </div>

          {infoMessage && (
            <div
              role="status"
              className="mb-4 rounded-2xl bg-success/10 border border-success/25 px-4 py-3 flex items-start gap-2.5 text-success text-xs font-medium leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>{infoMessage}</p>
                {!emailConfigured && (
                  <p className="text-muted">
                    Email delivery is not configured on this server yet. Switch to{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('recovery_code');
                        setError('');
                        setCode('');
                      }}
                      className="font-bold text-brand-black underline underline-offset-2"
                    >
                      Backup Recovery Code
                    </button>{' '}
                    to reset immediately.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* OTP Step 1: Request Code */}
          {method === 'otp' && step === 1 ? (
            <form onSubmit={handleRequestCode} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="reset-identifier"
                  className="flex items-center gap-1.5 text-sm font-semibold text-brand-black mb-1.5"
                >
                  <Mail className="w-4 h-4 text-muted" aria-hidden="true" />
                  Registered Email or Phone Number
                </label>
                <input
                  id="reset-identifier"
                  type="text"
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

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-danger/10 border border-danger/20 px-4 py-3 flex items-start gap-2 text-danger text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-brand-yellow hover:brightness-95 disabled:opacity-50 text-[#15140F] font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 transition text-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Sending code…' : 'Send 6-Digit Reset Code'}</span>
              </button>

              <p className="text-center text-xs text-muted">
                Already have a reset code?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setStep(2);
                    setError('');
                  }}
                  className="font-display font-bold text-brand-black hover:underline underline-offset-2"
                >
                  Enter code directly
                </button>
              </p>
            </form>
          ) : (
            /* OTP Step 2 OR Personal Recovery Code Reset Form */
            <form onSubmit={handleCompleteReset} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="reset-account-id"
                  className="flex items-center gap-1.5 text-sm font-semibold text-brand-black mb-1.5"
                >
                  <Mail className="w-4 h-4 text-muted" aria-hidden="true" />
                  Registered Email or Phone Number
                </label>
                <input
                  id="reset-account-id"
                  type="text"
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

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="reset-code"
                    className="flex items-center gap-1.5 text-sm font-semibold text-brand-black"
                  >
                    <KeyRound className="w-4 h-4 text-muted" aria-hidden="true" />
                    {method === 'recovery_code'
                      ? 'One-Time Backup Recovery Code'
                      : '6-Digit Verification Code'}
                  </label>

                  {method === 'otp' && (
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={handleRequestCode}
                      className="text-xs font-display font-bold text-brand-black hover:underline disabled:opacity-50 tabular-nums"
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend code'}
                    </button>
                  )}
                </div>

                <input
                  id="reset-code"
                  type="text"
                  inputMode={method === 'otp' ? 'numeric' : 'text'}
                  maxLength={method === 'otp' ? 6 : 16}
                  placeholder={
                    method === 'recovery_code'
                      ? 'ML-ABCD-1234'
                      : 'Enter 6-digit code'
                  }
                  value={code}
                  onChange={(e) => {
                    const val =
                      method === 'otp'
                        ? e.target.value.replace(/\D/g, '').slice(0, 6)
                        : e.target.value.toUpperCase();
                    setCode(val);
                    if (error) setError('');
                  }}
                  className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm font-mono tracking-widest text-brand-black placeholder:font-body placeholder:tracking-normal placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-new-password"
                  className="flex items-center gap-1.5 text-sm font-semibold text-brand-black mb-1.5"
                >
                  <Lock className="w-4 h-4 text-muted" aria-hidden="true" />
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="reset-new-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 characters with letters & numbers"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full bg-surface-alt rounded-xl pl-4 pr-11 py-3 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-brand-black"
                  >
                    {showPasswords ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      rules.minLength ? 'text-success' : 'text-muted'
                    }`}
                  >
                    <Check className="w-3 h-3" /> 8+ characters
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      rules.hasLetter ? 'text-success' : 'text-muted'
                    }`}
                  >
                    <Check className="w-3 h-3" /> Letter
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      rules.hasNumber ? 'text-success' : 'text-muted'
                    }`}
                  >
                    <Check className="w-3 h-3" /> Number
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-semibold text-brand-black mb-1.5"
                >
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm-password"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-danger/10 border border-danger/20 px-4 py-3 flex items-start gap-2 text-danger text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-brand-yellow hover:brightness-95 disabled:opacity-50 text-[#15140F] font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 transition text-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Resetting password…' : 'Reset Password'}</span>
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-black/8 dark:border-white/10 text-center">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
              <span>Resetting your password immediately revokes all active sessions</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
