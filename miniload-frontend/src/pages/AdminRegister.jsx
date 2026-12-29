import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  User,
  Mail,
  Phone,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { getAdminRegisterStatus, registerAdmin } from '../services/authService';

const PASSWORD_CHECKS = [
  { key: 'length', label: '12+ chars', test: (pw) => pw.length >= 12 },
  { key: 'upper', label: 'Uppercase', test: (pw) => /[A-Z]/.test(pw) },
  { key: 'lower', label: 'Lowercase', test: (pw) => /[a-z]/.test(pw) },
  { key: 'number', label: 'Number', test: (pw) => /\d/.test(pw) },
  { key: 'symbol', label: 'Symbol', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

export default function AdminRegister() {
  const navigate = useNavigate();
  const [status, setStatus] = useState({
    loading: true,
    enabled: false,
    emailRestricted: false,
    checkError: '',
  });

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    adminSecret: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await getAdminRegisterStatus();
        if (!active) return;
        setStatus({
          loading: false,
          enabled: res.enabled,
          emailRestricted: res.emailRestricted,
          checkError: '',
        });
      } catch (err) {
        if (!active) return;
        setStatus({
          loading: false,
          enabled: false,
          emailRestricted: false,
          checkError: err.message || 'Could not reach server.',
        });
      }
    };
    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const allPasswordChecksPass = PASSWORD_CHECKS.every((rule) =>
    rule.test(formData.password)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (
      !formData.name.trim() ||
      !formData.email.trim() ||
      !formData.password ||
      !formData.adminSecret.trim()
    ) {
      setError('Please fill name, email, password, and admin secret key.');
      return;
    }

    if (!allPasswordChecksPass) {
      setError(
        'Admin password must be at least 12 characters with uppercase, lowercase, a number, and a symbol.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await registerAdmin({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || undefined,
        password: formData.password,
        adminSecret: formData.adminSecret.trim(),
      });
      navigate('/login', {
        state: {
          registeredEmail: formData.email.trim(),
          registrationMessage:
            data?.message || 'Admin account created successfully. Please sign in.',
        },
      });
    } catch (err) {
      setError(err.message || 'Admin registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface font-body flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl shadow-xl shadow-black/10 p-6 sm:p-7 max-w-md w-full">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-brand-black text-brand-yellow flex items-center justify-center mb-3">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="font-display font-extrabold text-2xl text-brand-black">
            Admin Registration
          </h2>
          <p className="text-sm text-muted mt-1">
            Protected by server environment verification
          </p>
        </div>

        {status.loading ? (
          <div className="py-10 flex flex-col items-center justify-center text-muted gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-brand-black" />
            <p className="text-sm">Checking server configuration...</p>
          </div>
        ) : !status.enabled ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-amber-900">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-sm leading-relaxed">
                <p className="font-bold">Admin registration is disabled</p>
                <p className="mt-1 text-amber-900/90">
                  {status.checkError
                    ? status.checkError
                    : 'Set a strong server-side environment variable (minimum 16 characters) before creating an admin account:'}
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-white/80 border border-amber-200/80 p-3 font-mono text-xs text-brand-black space-y-1.5 overflow-x-auto">
              <div>ADMIN_REGISTER_SECRET=&lt;16+ char random secret&gt;</div>
              <div className="text-muted">ADMIN_ALLOWED_EMAILS=you@company.com</div>
            </div>
            <p className="text-xs text-amber-900/80">
              Add these in your server environment / <strong>Settings → Secrets</strong>,
              then restart the server. Never use a <code>VITE_</code> prefix for these keys.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {status.emailRestricted && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-900 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Only allowlisted admin emails are accepted.
              </div>
            )}

            <div>
              <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
                <User className="w-4 h-4 text-muted" aria-hidden="true" /> Full Name
              </label>
              <input
                type="text"
                name="name"
                autoComplete="name"
                placeholder="Admin full name"
                value={formData.name}
                onChange={handleChange}
                className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
              />
            </div>

            <div>
              <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
                <Mail className="w-4 h-4 text-muted" aria-hidden="true" /> Admin Email
              </label>
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="admin@company.com"
                value={formData.email}
                onChange={handleChange}
                className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-sm font-semibold text-brand-black mb-1">
                <span className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-muted" aria-hidden="true" /> Phone
                </span>
                <span className="text-xs font-normal text-muted">Optional</span>
              </label>
              <input
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="10-digit number"
                value={formData.phone}
                onChange={handleChange}
                className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
              />
            </div>

            <div>
              <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
                <Lock className="w-4 h-4 text-muted" aria-hidden="true" /> Strong Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  placeholder="12+ chars, upper, lower, number, symbol"
                  value={formData.password}
                  onChange={handleChange}
                  className="w-full bg-surface-alt rounded-xl pl-4 pr-11 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-brand-black hover:bg-black/5 transition"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {formData.password.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                  {PASSWORD_CHECKS.map((rule) => {
                    const passed = rule.test(formData.password);
                    return (
                      <span
                        key={rule.key}
                        className={`text-[11px] font-semibold ${
                          passed ? 'text-success' : 'text-muted'
                        }`}
                      >
                        {passed ? '✓' : '·'} {rule.label}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
                <KeyRound className="w-4 h-4 text-muted" aria-hidden="true" /> Admin Secret Key
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  name="adminSecret"
                  autoComplete="off"
                  placeholder="Enter server ADMIN_REGISTER_SECRET"
                  value={formData.adminSecret}
                  onChange={handleChange}
                  className="w-full bg-surface-alt rounded-xl pl-4 pr-11 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-brand-yellow"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((prev) => !prev)}
                  aria-label={showSecret ? 'Hide secret key' : 'Show secret key'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-brand-black hover:bg-black/5 transition"
                >
                  {showSecret ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && <p className="text-danger text-sm font-medium">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-brand-black text-white disabled:opacity-60 font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 hover:bg-black/90 transition"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-brand-yellow" aria-hidden="true" />
              )}
              {submitting ? 'Verifying & creating...' : 'Create Admin Account'}
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-black/5 flex items-center justify-between text-xs text-muted">
          <Link
            to="/login"
            className="inline-flex items-center gap-1 font-semibold text-brand-black hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back to login
          </Link>
          <Link to="/register" className="hover:text-brand-black hover:underline">
            Customer / Driver signup
          </Link>
        </div>
      </div>
    </div>
  );
}
