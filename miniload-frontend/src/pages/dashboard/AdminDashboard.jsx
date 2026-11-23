import React, { useState, useEffect } from 'react';
import { Users, Truck, Package, Clock, Loader2, AlertCircle, Check, X } from 'lucide-react';
import { getAdminStats, getAdminBookings, getPendingDrivers, approveDriver, rejectDriver } from '../../services/adminService';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [pendingDrivers, setPendingDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const loadData = async () => {
    setError('');
    try {
      const [statsData, bookingsData, driversData] = await Promise.all([
        getAdminStats(),
        getAdminBookings(),
        getPendingDrivers(),
      ]);
      setStats(statsData.stats);
      setBookings(bookingsData.bookings);
      setPendingDrivers(driversData.drivers);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApprove = async (id) => {
    setActionLoadingId(id);
    try {
      await approveDriver(id);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (id) => {
    setActionLoadingId(id);
    try {
      await rejectDriver(id);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const statusStyle = (status) => {
    if (status === 'delivered') return 'bg-success/10 text-success';
    if (status === 'pending') return 'bg-surface-alt text-muted';
    return 'bg-brand-yellow/20 text-brand-black';
  };

  const statCards = stats
    ? [
        { label: 'Customers', value: stats.total_customers, icon: Users },
        { label: 'Drivers', value: stats.total_drivers, icon: Truck },
        { label: 'Active Bookings', value: stats.active_bookings, icon: Package },
        { label: 'Pending Bookings', value: stats.pending_bookings, icon: Clock },
      ]
    : [];

  return (
    <div className="min-h-screen bg-surface font-body">
      <div className="bg-brand-black px-6 pt-6 pb-16">
        <p className="text-brand-yellow font-display font-semibold text-sm">Admin</p>
        <h1 className="text-white font-display font-extrabold text-2xl mt-1">Platform overview</h1>
      </div>

      <div className="max-w-3xl mx-auto px-4 -mt-10 relative z-10 space-y-4 pb-10">
        {error && (
          <div className="bg-danger/10 border border-danger/20 rounded-2xl p-4 flex items-center gap-2 text-danger text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" /> {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-10">
            <Loader2 className="w-7 h-7 text-brand-black animate-spin mx-auto" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {statCards.map((s) => (
                <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm">
                  <s.icon className="w-5 h-5 text-brand-black mb-2" />
                  <p className="font-display font-extrabold text-lg text-brand-black">{s.value}</p>
                  <p className="text-xs text-muted">{s.label}</p>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl shadow-sm">
              <h3 className="font-display font-bold text-brand-black px-5 pt-4 pb-2">
                Pending driver verifications ({pendingDrivers.length})
              </h3>
              {pendingDrivers.length === 0 && (
                <p className="text-sm text-muted px-5 pb-4">No pending verifications.</p>
              )}
              {pendingDrivers.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-5 py-3.5 border-t border-surface-alt">
                  <div>
                    <p className="font-semibold text-brand-black text-sm">{d.name}</p>
                    <p className="text-xs text-muted">{d.email} • {d.phone}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApprove(d.id)}
                      disabled={actionLoadingId === d.id}
                      className="bg-success disabled:opacity-50 text-white p-2 rounded-full"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleReject(d.id)}
                      disabled={actionLoadingId === d.id}
                      className="bg-danger/10 disabled:opacity-50 text-danger p-2 rounded-full"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <h3 className="font-display font-bold text-brand-black px-5 pt-4 pb-2">Recent bookings</h3>
              {bookings.length === 0 && <p className="text-sm text-muted px-5 pb-4">No bookings yet.</p>}
              <div className="divide-y divide-surface-alt">
                {bookings.map((b) => (
                  <div key={b.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-black">#{b.id}</p>
                      <p className="text-xs text-muted truncate">
                        {b.customer_name} • {b.driver_name || 'Unassigned'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusStyle(b.status)}`}>
                        {b.status}
                      </span>
                      <span className="font-display font-bold text-brand-black">₹{b.estimated_fare}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}