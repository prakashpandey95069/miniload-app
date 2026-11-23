import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Clock, CheckCircle2, PlusCircle, Loader2, AlertCircle } from 'lucide-react';
import { getMyBookings } from '../../services/bookingService';
import { useAuth } from '../../context/AuthContext';

export default function UserDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data = await getMyBookings();
        setBookings(data.bookings);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = [
    { label: 'Total', value: bookings.length, icon: Package },
    { label: 'Active', value: bookings.filter((b) => b.status !== 'delivered').length, icon: Clock },
    { label: 'Completed', value: bookings.filter((b) => b.status === 'delivered').length, icon: CheckCircle2 },
  ];

  const statusStyle = (status) =>
    status === 'delivered'
      ? 'bg-success/10 text-success'
      : status === 'pending'
      ? 'bg-surface-alt text-muted'
      : 'bg-brand-yellow/20 text-brand-black';

  return (
    <div className="min-h-screen bg-surface font-body">
      <div className="bg-brand-black px-6 pt-6 pb-16">
        <p className="text-brand-yellow font-display font-semibold text-sm">Welcome back</p>
        <h1 className="text-white font-display font-extrabold text-2xl mt-1">{user?.name}</h1>
      </div>

      <div className="max-w-2xl mx-auto px-4 -mt-10 relative z-10 space-y-4 pb-10">
        <div className="grid grid-cols-3 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm text-center">
              <s.icon className="w-5 h-5 text-brand-black mx-auto mb-2" />
              <p className="font-display font-extrabold text-xl text-brand-black">{s.value}</p>
              <p className="text-xs text-muted">{s.label}</p>
            </div>
          ))}
        </div>

        <button
          onClick={() => navigate('/')}
          className="w-full bg-brand-yellow text-brand-black font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2"
        >
          <PlusCircle className="w-4 h-4" /> New booking
        </button>

        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <h3 className="font-display font-bold text-brand-black px-5 pt-4 pb-2">Booking history</h3>

          {loading && (
            <div className="text-center py-8">
              <Loader2 className="w-6 h-6 text-brand-black animate-spin mx-auto" />
            </div>
          )}

          {error && (
            <div className="mx-5 mb-4 bg-danger/10 rounded-xl p-3 flex items-center gap-2 text-danger text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {!loading && !error && bookings.length === 0 && (
            <p className="text-sm text-muted px-5 pb-5">No bookings yet.</p>
          )}

          {!loading &&
            bookings.map((b) => (
              <div key={b.id} className="flex items-center justify-between px-5 py-3.5 border-t border-surface-alt">
                <div>
                  <p className="font-semibold text-brand-black text-sm">#{b.id} — {b.goods_category}</p>
                  <p className="text-xs text-muted truncate max-w-[200px]">
                    {b.pickup_address} → {b.drop_address}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusStyle(b.status)}`}>
                    {b.status}
                  </span>
                  <span className="font-display font-bold text-brand-black text-sm">₹{b.estimated_fare}</span>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}