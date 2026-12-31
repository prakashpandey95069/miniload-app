import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { User, Mail, Phone, Lock, UserPlus, Loader2, Package, Truck, Gift, Eye, EyeOff } from 'lucide-react';
import { registerUser } from '../services/authService';

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRefCode = (searchParams.get('ref') || '').trim().toUpperCase().slice(0, 16);
  const initialRole = searchParams.get('role') === 'driver' ? 'driver' : 'customer';

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: initialRole,
    referralCode: initialRefCode,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: name === 'referralCode' ? value.toUpperCase() : value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.name || !formData.email || !formData.phone || !formData.password) {
      setError('Please fill all fields');
      return;
    }
    if (
      formData.password.length < 8 ||
      !/[A-Za-z]/.test(formData.password) ||
      !/\d/.test(formData.password)
    ) {
      setError('Password must be at least 8 characters and include a letter and a number');
      return;
    }

    setLoading(true);
    try {
      const data = await registerUser({
        ...formData,
        referralCode: formData.referralCode.trim() || undefined,
      });
      navigate('/login', {
        state: {
          registeredEmail: formData.email.trim(),
          registrationMessage: data?.message || 'Account created successfully.',
        },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-surface font-body flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-3xl shadow-xl shadow-black/10 p-6 max-w-md w-full">
        <h2 className="font-display font-extrabold text-2xl text-brand-black text-center">Create account</h2>
        <p className="text-sm text-muted text-center mb-6">Book goods transport in minutes</p>

        {/* Role selector — Rapido isi tarah "Ride" vs "Captain" poochta hai signup pe */}
        <div className="grid grid-cols-2 gap-2 mb-5 bg-surface-alt p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setFormData({ ...formData, role: 'customer' })}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-display font-bold transition-all ${
              formData.role === 'customer' ? 'bg-brand-black text-white' : 'text-muted'
            }`}
          >
            <Package className="w-4 h-4" /> Book transport
          </button>
          <button
            type="button"
            onClick={() => setFormData({ ...formData, role: 'driver' })}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-display font-bold transition-all ${
              formData.role === 'driver' ? 'bg-brand-black text-white' : 'text-muted'
            }`}
          >
            <Truck className="w-4 h-4" /> Drive & earn
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
              <User className="w-4 h-4 text-muted" /> Full Name
            </label>
            <input
              type="text"
              name="name"
              placeholder="Your name"
              value={formData.name}
              onChange={handleChange}
              className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
              <Mail className="w-4 h-4 text-muted" /> Email
            </label>
            <input
              type="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
              <Phone className="w-4 h-4 text-muted" /> Phone
            </label>
            <input
              type="tel"
              name="phone"
              placeholder="10-digit number"
              value={formData.phone}
              onChange={handleChange}
              className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
            />
          </div>

          <div>
            <label className="flex items-center justify-between text-sm font-semibold text-brand-black mb-1">
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-muted" /> Password
              </span>
              {formData.password.length > 0 && (
                <span
                  className={`text-xs font-semibold ${
                    formData.password.length < 8 ||
                    !/[A-Za-z]/.test(formData.password) ||
                    !/\d/.test(formData.password)
                      ? 'text-danger'
                      : formData.password.length >= 10 &&
                        /[A-Z]/.test(formData.password) &&
                        /\d/.test(formData.password)
                      ? 'text-success'
                      : 'text-amber-700'
                  }`}
                >
                  {formData.password.length < 8
                    ? 'Min 8 chars'
                    : !/[A-Za-z]/.test(formData.password) ||
                      !/\d/.test(formData.password)
                    ? 'Add letter & number'
                    : formData.password.length >= 10 &&
                      /[A-Z]/.test(formData.password) &&
                      /\d/.test(formData.password)
                    ? 'Strong'
                    : 'Good'}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="new-password"
                placeholder="8+ characters with letter & number"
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
          </div>

          <div>
            <label className="flex items-center justify-between text-sm font-semibold text-brand-black mb-1">
              <span className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-muted" /> Referral Code
              </span>
              <span className="text-xs font-medium text-success">
                Optional · Get ₹75 credit
              </span>
            </label>
            <input
              type="text"
              name="referralCode"
              maxLength={16}
              placeholder="Enter friend's code (e.g. ML7K4P9X)"
              value={formData.referralCode}
              onChange={handleChange}
              className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm font-mono uppercase tracking-wider outline-none focus:ring-2 focus:ring-brand-yellow"
            />
          </div>

          {error && <p className="text-danger text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-yellow disabled:opacity-60 text-brand-black font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
            {loading ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <p className="text-center text-sm text-muted mt-4">
          Already have an account?{' '}
          <Link to="/login" className="text-brand-black font-semibold hover:underline">
            Login
          </Link>
        </p>
        <p className="text-center text-xs text-muted/80 mt-2">
          <Link to="/admin/register" className="hover:text-brand-black hover:underline">
            Admin registration
          </Link>
        </p>
      </div>
    </div>
  );
}