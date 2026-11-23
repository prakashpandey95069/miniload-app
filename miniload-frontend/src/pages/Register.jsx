import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { User, Mail, Phone, Lock, UserPlus, Loader2, Package, Truck } from 'lucide-react';
import { registerUser } from '../services/authService';

export default function Register() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'customer',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.name || !formData.email || !formData.phone || !formData.password) {
      setError('Please fill all fields');
      return;
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      await registerUser(formData);
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface font-body flex items-center justify-center p-6">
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
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-black mb-1">
              <Lock className="w-4 h-4 text-muted" /> Password
            </label>
            <input
              type="password"
              name="password"
              placeholder="At least 6 characters"
              value={formData.password}
              onChange={handleChange}
              className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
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
      </div>
    </div>
  );
}