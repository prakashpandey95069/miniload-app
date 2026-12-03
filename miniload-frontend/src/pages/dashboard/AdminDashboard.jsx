import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Star,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  getAdminStats,
  getAdminBookings,
  getAdminDrivers,
  getAdminCustomers,
  getAdminPayouts,
  approveDriver,
  rejectDriver,
  assignDriverToBookingAdmin,
} from '../../services/adminService';
import { cancelBooking } from '../../services/bookingService';
import DriverProfileModal from '../../components/DriverProfileModal';
import AdminPayoutsPanel from '../../components/AdminPayoutsPanel';

const VEHICLE_LABELS = {
  e_rickshaw: 'E-Rickshaw Loader',
  tata_ace: 'Tata Ace',
  pickup_8ft: '8ft Pickup Truck',
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: Package },
  { id: 'drivers', label: 'Drivers & KYC', icon: Truck },
  { id: 'payouts', label: 'Payouts', icon: Wallet },
  { id: 'customers', label: 'Customers', icon: Users },
];

const BOOKING_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'active', label: 'In Progress' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const DRIVER_FILTERS = [
  { id: 'pending', label: 'Pending KYC' },
  { id: 'approved', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All Drivers' },
];

const formatCurrency = (amount) => {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const formatDateShort = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const escapeCsvCell = (value) => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const downloadCsv = (filename, headers, rows) => {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [payoutsData, setPayoutsData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Bookings filter & action state
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [assigningBookingId, setAssigningBookingId] = useState(null);
  const [selectedDriverByBooking, setSelectedDriverByBooking] = useState({});
  const [confirmCancelBookingId, setConfirmCancelBookingId] = useState(null);
  const [cancellingBookingId, setCancellingBookingId] = useState(null);
  const [driverProfileBookingId, setDriverProfileBookingId] = useState(null);

  // Drivers filter & KYC state
  const [driverSearch, setDriverSearch] = useState('');
  const [driverFilter, setDriverFilter] = useState('pending');
  const [actionLoadingDriverId, setActionLoadingDriverId] = useState(null);
  const [expandedDriverId, setExpandedDriverId] = useState(null);
  const [rejectingDriverId, setRejectingDriverId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');

  // Customers filter state
  const [customerSearch, setCustomerSearch] = useState('');

  const showSuccessFeedback = (msg) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const loadData = useCallback(async (isManualRefresh = false) => {
    setError('');
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [statsRes, bookingsRes, driversRes, customersRes, payoutsRes] = await Promise.all([
        getAdminStats(),
        getAdminBookings(100),
        getAdminDrivers(),
        getAdminCustomers(),
        getAdminPayouts(),
      ]);

      setStats(statsRes?.stats || null);
      setBookings(Array.isArray(bookingsRes?.bookings) ? bookingsRes.bookings : []);
      setDrivers(Array.isArray(driversRes?.drivers) ? driversRes.drivers : []);
      setCustomers(Array.isArray(customersRes?.customers) ? customersRes.customers : []);
      setPayoutsData(payoutsRes || null);
      setLastUpdatedAt(new Date());
    } catch (err) {
      setError(err.message || 'Failed to load admin console data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Derived collections
  const pendingDrivers = useMemo(
    () => drivers.filter((d) => d.verification_status === 'pending'),
    [drivers]
  );

  const availableVerifiedDrivers = useMemo(
    () =>
      drivers.filter(
        (d) =>
          d.is_verified &&
          d.verification_status === 'approved' &&
          Number(d.active_trips || 0) === 0
      ),
    [drivers]
  );

  const pendingBookingsList = useMemo(
    () => bookings.filter((b) => b.status === 'pending'),
    [bookings]
  );

  const bookingCounts = useMemo(() => {
    const counts = { all: bookings.length, pending: 0, active: 0, delivered: 0, cancelled: 0 };
    for (const b of bookings) {
      if (b.status === 'pending') counts.pending += 1;
      else if (b.status === 'accepted' || b.status === 'picked_up') counts.active += 1;
      else if (b.status === 'delivered') counts.delivered += 1;
      else if (b.status === 'cancelled') counts.cancelled += 1;
    }
    return counts;
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingFilter === 'pending' && b.status !== 'pending') return false;
      if (
        bookingFilter === 'active' &&
        b.status !== 'accepted' &&
        b.status !== 'picked_up'
      ) {
        return false;
      }
      if (bookingFilter === 'delivered' && b.status !== 'delivered') return false;
      if (bookingFilter === 'cancelled' && b.status !== 'cancelled') return false;

      if (!q) return true;
      const haystack = [
        `#${b.id}`,
        String(b.id),
        b.customer_name,
        b.customer_phone,
        b.driver_name,
        b.pickup_address,
        b.drop_address,
        VEHICLE_LABELS[b.vehicle_type] || b.vehicle_type,
        b.goods_category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bookings, bookingFilter, bookingSearch]);

  const driverCounts = useMemo(() => {
    const counts = { all: drivers.length, pending: 0, approved: 0, rejected: 0 };
    for (const d of drivers) {
      if (d.verification_status === 'pending') counts.pending += 1;
      else if (d.verification_status === 'approved') counts.approved += 1;
      else counts.rejected += 1;
    }
    return counts;
  }, [drivers]);

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    return drivers.filter((d) => {
      if (driverFilter !== 'all' && d.verification_status !== driverFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        d.name,
        d.email,
        d.phone,
        d.vehicle_number,
        d.license_number,
        VEHICLE_LABELS[d.vehicle_type] || d.vehicle_type,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [drivers, driverFilter, driverSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      const haystack = [c.name, c.email, c.phone, c.referral_code]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [customers, customerSearch]);

  // Handlers
  const handleApproveDriver = async (driver) => {
    setActionLoadingDriverId(driver.id);
    setError('');
    try {
      await approveDriver(driver.id);
      setRejectingDriverId(null);
      showSuccessFeedback(`${driver.name} verified and enabled for trips.`);
      await loadData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingDriverId(null);
    }
  };

  const handleConfirmRejectDriver = async (driver) => {
    setActionLoadingDriverId(driver.id);
    setError('');
    try {
      await rejectDriver(driver.id, rejectNote.trim());
      setRejectingDriverId(null);
      setRejectNote('');
      showSuccessFeedback(`Updated status for ${driver.name} to rejected.`);
      await loadData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingDriverId(null);
    }
  };

  const handleAssignDriver = async (bookingId) => {
    const driverId = Number(selectedDriverByBooking[bookingId]);
    if (!driverId) return;
    setAssigningBookingId(bookingId);
    setError('');
    try {
      const res = await assignDriverToBookingAdmin(bookingId, driverId);
      setSelectedDriverByBooking((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      showSuccessFeedback(res?.message || `Driver assigned to booking #${bookingId}.`);
      await loadData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setAssigningBookingId(null);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    setCancellingBookingId(bookingId);
    setError('');
    try {
      await cancelBooking(bookingId);
      setConfirmCancelBookingId(null);
      showSuccessFeedback(`Booking #${bookingId} cancelled.`);
      await loadData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingBookingId(null);
    }
  };

  const handleExportBookingsCsv = () => {
    const headers = [
      'Booking ID',
      'Created At',
      'Status',
      'Customer',
      'Customer Phone',
      'Driver',
      'Vehicle',
      'Goods',
      'Weight (kg)',
      'Pickup',
      'Drop',
      'Fare (INR)',
      'Payment Status',
      'Payment Method',
    ];
    const rows = filteredBookings.map((b) => [
      b.id,
      b.created_at || '',
      b.status || '',
      b.customer_name || '',
      b.customer_phone || '',
      b.driver_name || 'Unassigned',
      VEHICLE_LABELS[b.vehicle_type] || b.vehicle_type || '',
      b.goods_category || '',
      b.approx_weight || '',
      b.pickup_address || '',
      b.drop_address || '',
      b.estimated_fare || 0,
      b.payment_status || 'pending',
      b.payment_method || '',
    ]);
    downloadCsv(`miniload-bookings-${bookingFilter}.csv`, headers, rows);
    showSuccessFeedback(`Exported ${rows.length} bookings to CSV.`);
  };

  const handleExportCustomersCsv = () => {
    const headers = [
      'Customer ID',
      'Name',
      'Email',
      'Phone',
      'Joined Date',
      'Total Bookings',
      'Delivered Trips',
      'Lifetime Spend (INR)',
      'Referral Code',
      'Referral Credits (INR)',
    ];
    const rows = filteredCustomers.map((c) => [
      c.id,
      c.name || '',
      c.email || '',
      c.phone || '',
      c.created_at || '',
      c.total_bookings || 0,
      c.delivered_bookings || 0,
      c.total_spent || 0,
      c.referral_code || '',
      c.referral_credits || 0,
    ]);
    downloadCsv('miniload-customers.csv', headers, rows);
    showSuccessFeedback(`Exported ${rows.length} customers to CSV.`);
  };

  const statusMeta = (status) => {
    switch (status) {
      case 'delivered':
        return { label: 'Delivered', colorClass: 'text-success' };
      case 'cancelled':
        return { label: 'Cancelled', colorClass: 'text-danger' };
      case 'picked_up':
        return { label: 'In transit', colorClass: 'text-brand-black' };
      case 'accepted':
        return { label: 'Assigned', colorClass: 'text-brand-black' };
      default:
        return { label: 'Pending', colorClass: 'text-amber-700' };
    }
  };

  const completionRate = useMemo(() => {
    const total = Number(stats?.total_bookings) || 0;
    const delivered = Number(stats?.delivered_bookings) || 0;
    if (total === 0) return 0;
    return Math.round((delivered / total) * 100);
  }, [stats]);

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-surface font-body">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Workspace Sidebar */}
          <aside className="w-full lg:w-60 shrink-0 lg:sticky lg:top-20 space-y-4">
            <div className="bg-white rounded-2xl border border-black/10 p-3">
              <div className="px-2.5 pt-1 pb-3 border-b border-black/8 mb-2 hidden lg:block">
                <p className="text-xs font-semibold text-muted">Operations Console</p>
                <p className="font-display font-extrabold text-base text-brand-black mt-0.5">
                  MiniLoad Admin
                </p>
              </div>

              <nav
                aria-label="Admin sections"
                className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible"
              >
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const pendingPayoutDrivers = Number(payoutsData?.summary?.pending_drivers_count) || 0;
                  const countHint =
                    item.id === 'drivers' && pendingDrivers.length > 0
                      ? pendingDrivers.length
                      : item.id === 'bookings' && pendingBookingsList.length > 0
                      ? pendingBookingsList.length
                      : item.id === 'payouts' && pendingPayoutDrivers > 0
                      ? pendingPayoutDrivers
                      : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-yellow ${
                        isActive
                          ? 'bg-brand-black text-white'
                          : 'text-muted hover:text-brand-black hover:bg-surface-alt'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-brand-yellow' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>

                      {countHint !== null && (
                        <span
                          className={`text-xs font-display font-bold tabular-nums ${
                            isActive ? 'text-brand-yellow' : 'text-amber-700'
                          }`}
                        >
                          {countHint}
                        </span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => navigate('/architecture')}
                  className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 text-muted hover:text-brand-black hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand-yellow lg:mt-1 lg:pt-3 lg:border-t lg:border-black/8 lg:rounded-t-none"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Server className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>System Architecture</span>
                  </span>
                </button>
              </nav>
            </div>

            {/* Quiet Dispatch Summary */}
            {!loading && stats && (
              <div className="hidden lg:block bg-white rounded-2xl border border-black/10 p-4 space-y-3">
                <p className="text-xs font-display font-bold text-brand-black">
                  Dispatch Readiness
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Idle verified drivers</span>
                    <span className="font-display font-bold text-brand-black tabular-nums">
                      {availableVerifiedDrivers.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Unassigned loads</span>
                    <span
                      className={`font-display font-bold tabular-nums ${
                        pendingBookingsList.length > 0 ? 'text-amber-700' : 'text-success'
                      }`}
                    >
                      {pendingBookingsList.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">KYC queue</span>
                    <span
                      className={`font-display font-bold tabular-nums ${
                        pendingDrivers.length > 0 ? 'text-amber-700' : 'text-success'
                      }`}
                    >
                      {pendingDrivers.length}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-black/8 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('payouts')}
                      className="text-muted hover:text-brand-black transition-colors text-left"
                    >
                      Pending payroll
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payouts')}
                      className={`font-display font-bold tabular-nums ${
                        (Number(payoutsData?.summary?.pending_net_settlements) || 0) > 0
                          ? 'text-amber-700'
                          : 'text-success'
                      }`}
                    >
                      {formatCurrency(payoutsData?.summary?.pending_net_settlements || 0)}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>

          {/* Main Workspace Viewport */}
          <main className="flex-1 min-w-0 w-full space-y-5">
            {/* Contextual Top Bar */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/8">
              <div>
                <p className="text-xs font-medium text-muted">
                  Admin <span aria-hidden="true">/</span>{' '}
                  <span className="text-brand-black font-semibold">{activeNavLabel}</span>
                </p>
                <h1 className="font-display font-extrabold text-2xl text-brand-black mt-0.5">
                  {activeTab === 'overview' && 'Platform Overview'}
                  {activeTab === 'bookings' && 'Bookings & Dispatch'}
                  {activeTab === 'drivers' && 'Driver Fleet & KYC'}
                  {activeTab === 'payouts' && 'Driver Payouts & Payroll'}
                  {activeTab === 'customers' && 'Customer Directory'}
                </h1>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {lastUpdatedAt && (
                  <span className="text-xs text-muted tabular-nums hidden sm:inline">
                    Updated {lastUpdatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => loadData(true)}
                  disabled={loading || refreshing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-brand-black bg-white border border-black/10 hover:bg-surface-alt rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand-yellow"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>

                {activeTab === 'bookings' && (
                  <button
                    type="button"
                    onClick={handleExportBookingsCsv}
                    disabled={filteredBookings.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-yellow"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                )}

                {activeTab === 'customers' && (
                  <button
                    type="button"
                    onClick={handleExportCustomersCsv}
                    disabled={filteredCustomers.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-yellow"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>
            </header>

            {/* Feedback & Error Banners */}
            {feedback && (
              <div
                role="status"
                className="bg-success/10 border border-success/25 rounded-2xl px-4 py-3 flex items-center gap-2 text-success text-sm font-medium"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{feedback}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="bg-danger/10 border border-danger/25 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-danger text-sm"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Dismiss error"
                  className="p-1 rounded-lg hover:bg-danger/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Loading Skeleton */}
            {loading ? (
              <div className="space-y-4 animate-pulse">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-28 rounded-2xl bg-white border border-black/10 p-4"
                    />
                  ))}
                </div>
                <div className="h-64 rounded-2xl bg-white border border-black/10" />
              </div>
            ) : (
              <>
                {/* ====================================================== */}
                {/* TAB 1: OVERVIEW                                        */}
                {/* ====================================================== */}
                {activeTab === 'overview' && stats && (
                  <div className="space-y-5">
                    {/* KPI Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      <div className="bg-white rounded-2xl border border-black/10 p-5">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Gross Revenue</span>
                          <IndianRupee className="w-4 h-4 text-brand-black" aria-hidden="true" />
                        </div>
                        <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
                          {formatCurrency(stats.total_revenue)}
                        </p>
                        <p className="text-xs text-muted mt-1.5 tabular-nums">
                          Collected {formatCurrency(stats.collected_revenue)} · Pending{' '}
                          {formatCurrency(stats.pending_revenue)}
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-black/10 p-5">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Total Bookings</span>
                          <Package className="w-4 h-4 text-brand-black" aria-hidden="true" />
                        </div>
                        <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
                          {stats.total_bookings ?? 0}
                        </p>
                        <p className="text-xs text-muted mt-1.5 tabular-nums">
                          {stats.active_bookings ?? 0} active · {completionRate}% completion rate
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-black/10 p-5">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Driver Partners</span>
                          <Truck className="w-4 h-4 text-brand-black" aria-hidden="true" />
                        </div>
                        <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
                          {stats.verified_drivers ?? 0}{' '}
                          <span className="text-sm font-semibold text-muted">
                            / {stats.total_drivers ?? 0}
                          </span>
                        </p>
                        <p className="text-xs text-muted mt-1.5 tabular-nums">
                          Verified partners · {stats.pending_drivers ?? 0} pending KYC
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-black/10 p-5">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Service Quality</span>
                          <Star
                            className="w-4 h-4 fill-brand-yellow text-brand-yellow"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
                          {Number(stats.total_ratings) > 0
                            ? `${Number(stats.avg_driver_rating).toFixed(1)} / 5`
                            : 'No ratings'}
                        </p>
                        <p className="text-xs text-muted mt-1.5 tabular-nums">
                          {stats.total_ratings ?? 0} reviews · {stats.total_customers ?? 0} customers
                        </p>
                      </div>
                    </div>

                    {/* Analytics Split: Fleet Mix + Status Distribution */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <section className="lg:col-span-7 bg-white rounded-2xl border border-black/10 p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h2 className="font-display font-bold text-base text-brand-black">
                              Fleet Demand &amp; Revenue Mix
                            </h2>
                            <p className="text-xs text-muted mt-0.5">
                              Trip volume and revenue earned across MiniLoad vehicle categories.
                            </p>
                          </div>
                        </div>

                        {Array.isArray(stats.vehicle_breakdown) &&
                        stats.vehicle_breakdown.length > 0 ? (
                          <div className="space-y-4 pt-1">
                            {stats.vehicle_breakdown.map((row) => {
                              const totalBookingsCount = Math.max(
                                1,
                                Number(stats.total_bookings) || 1
                              );
                              const sharePct = Math.round(
                                (Number(row.booking_count) / totalBookingsCount) * 100
                              );
                              return (
                                <div key={row.vehicle_type} className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-3 text-sm">
                                    <span className="font-semibold text-brand-black">
                                      {VEHICLE_LABELS[row.vehicle_type] || row.vehicle_type}
                                    </span>
                                    <div className="flex items-center gap-3 text-xs tabular-nums">
                                      <span className="text-muted">
                                        {row.booking_count} trips ({sharePct}%)
                                      </span>
                                      <span className="font-display font-bold text-brand-black">
                                        {formatCurrency(row.revenue)}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="h-2 w-full rounded-full bg-surface-alt overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-brand-yellow"
                                      style={{ width: `${Math.max(sharePct, 4)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-sm text-muted py-6">
                            Vehicle analytics will appear once customers place bookings.
                          </p>
                        )}
                      </section>

                      <section className="lg:col-span-5 bg-white rounded-2xl border border-black/10 p-5 space-y-4">
                        <div>
                          <h2 className="font-display font-bold text-base text-brand-black">
                            Order Fulfillment Breakdown
                          </h2>
                          <p className="text-xs text-muted mt-0.5">
                            Current distribution of all recorded bookings.
                          </p>
                        </div>

                        <div className="divide-y divide-black/8">
                          {[
                            {
                              label: 'Delivered',
                              count: Number(stats.delivered_bookings) || 0,
                              color: 'text-success',
                            },
                            {
                              label: 'Active / In Transit',
                              count: Math.max(
                                0,
                                (Number(stats.active_bookings) || 0) -
                                  (Number(stats.pending_bookings) || 0)
                              ),
                              color: 'text-brand-black',
                            },
                            {
                              label: 'Pending Driver Assignment',
                              count: Number(stats.pending_bookings) || 0,
                              color: 'text-amber-700',
                            },
                            {
                              label: 'Cancelled',
                              count: Number(stats.cancelled_bookings) || 0,
                              color: 'text-danger',
                            },
                          ].map((item) => {
                            const total = Math.max(1, Number(stats.total_bookings) || 1);
                            const pct =
                              Number(stats.total_bookings) > 0
                                ? Math.round((item.count / total) * 100)
                                : 0;
                            return (
                              <div
                                key={item.label}
                                className="py-3 flex items-center justify-between gap-3 text-sm"
                              >
                                <span className={`font-medium ${item.color}`}>
                                  {item.label}
                                </span>
                                <span className="font-display font-bold text-brand-black tabular-nums">
                                  {item.count}{' '}
                                  <span className="text-xs font-normal text-muted">
                                    ({pct}%)
                                  </span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </div>

                    {/* Priority Action Queues */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* Pending KYC Queue Preview */}
                      <section className="bg-white rounded-2xl border border-black/10 overflow-hidden">
                        <div className="px-5 py-4 border-b border-black/8 flex items-center justify-between gap-2">
                          <div>
                            <h2 className="font-display font-bold text-sm text-brand-black">
                              Pending KYC Approvals ({pendingDrivers.length})
                            </h2>
                            <p className="text-xs text-muted mt-0.5">
                              Drivers waiting for document verification.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDriverFilter('pending');
                              setActiveTab('drivers');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-display font-bold text-brand-black hover:underline underline-offset-2 whitespace-nowrap shrink-0"
                          >
                            <span>Review all</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {pendingDrivers.length === 0 ? (
                          <div className="px-5 py-8 text-center">
                            <p className="text-sm font-semibold text-brand-black">
                              All caught up
                            </p>
                            <p className="text-xs text-muted mt-1">
                              No driver KYC applications are waiting for review.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-black/8">
                            {pendingDrivers.slice(0, 4).map((d) => (
                              <div
                                key={d.id}
                                className="px-5 py-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-display font-bold text-sm text-brand-black truncate">
                                    {d.name}
                                  </p>
                                  <p className="text-xs text-muted truncate">
                                    {d.vehicle_number
                                      ? `${VEHICLE_LABELS[d.vehicle_type] || d.vehicle_type} · ${d.vehicle_number}`
                                      : 'Awaiting KYC upload'}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleApproveDriver(d)}
                                    disabled={actionLoadingDriverId === d.id}
                                    className="inline-flex items-center gap-1 bg-success text-white px-3 py-1.5 rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDriverFilter('pending');
                                      setExpandedDriverId(d.id);
                                      setActiveTab('drivers');
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-surface-alt hover:bg-black/10 text-brand-black whitespace-nowrap"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>

                      {/* Unassigned Loads Queue Preview */}
                      <section className="bg-white rounded-2xl border border-black/10 overflow-hidden">
                        <div className="px-5 py-4 border-b border-black/8 flex items-center justify-between gap-2">
                          <div>
                            <h2 className="font-display font-bold text-sm text-brand-black">
                              Unassigned Pending Loads ({pendingBookingsList.length})
                            </h2>
                            <p className="text-xs text-muted mt-0.5">
                              Dispatch verified drivers manually when needed.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setBookingFilter('pending');
                              setActiveTab('bookings');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-display font-bold text-brand-black hover:underline underline-offset-2 whitespace-nowrap shrink-0"
                          >
                            <span>Open dispatch</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {pendingBookingsList.length === 0 ? (
                          <div className="px-5 py-8 text-center">
                            <p className="text-sm font-semibold text-brand-black">
                              Zero unassigned loads
                            </p>
                            <p className="text-xs text-muted mt-1">
                              Every active booking has an assigned driver partner.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-black/8">
                            {pendingBookingsList.slice(0, 4).map((b) => (
                              <div
                                key={b.id}
                                className="px-5 py-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-display font-bold text-sm text-brand-black tabular-nums">
                                    #{b.id} · {b.customer_name}
                                  </p>
                                  <p className="text-xs text-muted truncate">
                                    {b.pickup_address} → {b.drop_address}
                                  </p>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                  <p className="font-display font-bold text-sm text-brand-black">
                                    {formatCurrency(b.estimated_fare)}
                                  </p>
                                  <p className="text-[11px] text-muted">
                                    {VEHICLE_LABELS[b.vehicle_type] || b.vehicle_type}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                )}

                {/* ====================================================== */}
                {/* TAB 2: BOOKINGS & DISPATCH                             */}
                {/* ====================================================== */}
                {activeTab === 'bookings' && (
                  <section className="bg-white rounded-2xl border border-black/10 overflow-hidden">
                    {/* Search + Filter Toolbar */}
                    <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div
                        role="tablist"
                        aria-label="Filter bookings by status"
                        className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl overflow-x-auto max-w-full"
                      >
                        {BOOKING_FILTERS.map((f) => {
                          const selected = bookingFilter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setBookingFilter(f.id)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                                selected
                                  ? 'bg-white text-brand-black shadow-xs'
                                  : 'text-muted hover:text-brand-black'
                              }`}
                            >
                              {f.label} ({bookingCounts[f.id]})
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative w-full md:w-72">
                        <Search
                          className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={bookingSearch}
                          onChange={(e) => setBookingSearch(e.target.value)}
                          placeholder="Search #ID, customer, driver, route..."
                          aria-label="Search bookings"
                          className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface-alt rounded-xl text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                        />
                      </div>
                    </div>

                    {/* Bookings List */}
                    {filteredBookings.length === 0 ? (
                      <div className="px-6 py-12 text-center space-y-2">
                        <p className="font-display font-bold text-base text-brand-black">
                          No matching bookings
                        </p>
                        <p className="text-xs text-muted">
                          Try clearing your search query or switching to another status filter.
                        </p>
                        {(bookingSearch || bookingFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setBookingSearch('');
                              setBookingFilter('all');
                            }}
                            className="mt-2 px-4 py-2 text-xs font-display font-bold bg-surface-alt hover:bg-black/10 text-brand-black rounded-xl"
                          >
                            Reset filters
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-black/8">
                        {filteredBookings.map((b) => {
                          const meta = statusMeta(b.status);
                          const canCancel =
                            b.status === 'pending' || b.status === 'accepted';
                          const isPending = b.status === 'pending';
                          const isConfirmingCancel = confirmCancelBookingId === b.id;

                          return (
                            <div key={b.id} className="p-4 sm:p-5 space-y-3 hover:bg-surface/60 transition-colors">
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                {/* Left Details */}
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted tabular-nums">
                                    <span className="font-display font-extrabold text-sm text-brand-black">
                                      #{b.id}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className={`font-semibold ${meta.colorClass}`}>
                                      {meta.label}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatDateTime(b.created_at)}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {VEHICLE_LABELS[b.vehicle_type] || b.vehicle_type}
                                    </span>
                                    {b.approx_weight && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{b.approx_weight} kg</span>
                                      </>
                                    )}
                                  </div>

                                  <p className="text-sm font-medium text-brand-black leading-snug">
                                    {b.pickup_address || 'Pickup'} → {b.drop_address || 'Drop'}
                                  </p>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                                    <span>
                                      Customer:{' '}
                                      <strong className="text-brand-black font-semibold">
                                        {b.customer_name}
                                      </strong>
                                      {b.customer_phone ? ` (${b.customer_phone})` : ''}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Driver:{' '}
                                      <strong className="text-brand-black font-semibold">
                                        {b.driver_name || 'Unassigned'}
                                      </strong>
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        b.payment_status === 'paid'
                                          ? 'text-success font-semibold'
                                          : 'text-muted'
                                      }
                                    >
                                      {b.payment_status === 'paid'
                                        ? `Paid${b.payment_method ? ` (${b.payment_method.toUpperCase()})` : ''}`
                                        : 'Payment pending'}
                                    </span>
                                  </div>
                                </div>

                                {/* Right Fare + Actions */}
                                <div className="flex flex-wrap lg:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0">
                                  <div className="text-left lg:text-right tabular-nums mr-1">
                                    <p className="font-display font-extrabold text-base text-brand-black">
                                      {formatCurrency(b.estimated_fare)}
                                    </p>
                                    {Number(b.referral_discount) > 0 && (
                                      <p className="text-[11px] text-success font-medium">
                                        -₹{b.referral_discount} credit
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 flex-wrap">
                                    {b.driver_id && (
                                      <button
                                        type="button"
                                        onClick={() => setDriverProfileBookingId(b.id)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-black border border-black/10 bg-white hover:bg-surface-alt rounded-xl transition whitespace-nowrap"
                                      >
                                        <UserCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                                        Driver
                                      </button>
                                    )}

                                    {b.status !== 'cancelled' && (
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/tracking/${b.id}`)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/10 rounded-xl transition whitespace-nowrap"
                                      >
                                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                                        Track
                                      </button>
                                    )}

                                    {canCancel && !isConfirmingCancel && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmCancelBookingId(b.id)}
                                        className="px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/10 rounded-xl transition whitespace-nowrap"
                                      >
                                        Cancel
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Manual Driver Assignment Bar for Pending Bookings */}
                              {isPending && (
                                <div className="pt-2.5 border-t border-black/6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <span className="text-xs font-semibold text-muted">
                                    Manual Dispatch:
                                  </span>
                                  {availableVerifiedDrivers.length > 0 ? (
                                    <div className="flex items-center gap-2 flex-1 sm:max-w-md">
                                      <select
                                        aria-label={`Select driver to assign to booking #${b.id}`}
                                        value={selectedDriverByBooking[b.id] || ''}
                                        onChange={(e) =>
                                          setSelectedDriverByBooking((prev) => ({
                                            ...prev,
                                            [b.id]: e.target.value,
                                          }))
                                        }
                                        className="flex-1 bg-surface-alt rounded-xl px-3 py-1.5 text-xs text-brand-black outline-none border border-black/10 focus:border-brand-yellow"
                                      >
                                        <option value="">Select available verified driver...</option>
                                        {availableVerifiedDrivers.map((d) => (
                                          <option key={d.id} value={d.id}>
                                            {d.name}
                                            {d.vehicle_type
                                              ? ` (${VEHICLE_LABELS[d.vehicle_type] || d.vehicle_type})`
                                              : ''}
                                            {d.vehicle_number ? ` · ${d.vehicle_number}` : ''}
                                          </option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        disabled={
                                          !selectedDriverByBooking[b.id] ||
                                          assigningBookingId === b.id
                                        }
                                        onClick={() => handleAssignDriver(b.id)}
                                        className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-display font-bold bg-brand-yellow hover:brightness-95 text-brand-black rounded-xl disabled:opacity-40 whitespace-nowrap shrink-0"
                                      >
                                        {assigningBookingId === b.id && (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        )}
                                        Assign
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted">
                                      No idle verified drivers currently available.
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Inline Admin Cancel Confirmation */}
                              {canCancel && isConfirmingCancel && (
                                <div className="pt-2.5 border-t border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <p className="text-xs text-danger font-medium">
                                    Confirm cancellation of booking #{b.id}? Customer and driver will be notified.
                                  </p>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelBookingId(null)}
                                      className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-brand-black"
                                    >
                                      Keep
                                    </button>
                                    <button
                                      type="button"
                                      disabled={cancellingBookingId === b.id}
                                      onClick={() => handleCancelBooking(b.id)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-danger text-white rounded-xl hover:opacity-90 disabled:opacity-50"
                                    >
                                      {cancellingBookingId === b.id && (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      )}
                                      Confirm Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* ====================================================== */}
                {/* TAB 3: DRIVERS & KYC                                   */}
                {/* ====================================================== */}
                {activeTab === 'drivers' && (
                  <section className="bg-white rounded-2xl border border-black/10 overflow-hidden">
                    {/* Search + Filter Toolbar */}
                    <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div
                        role="tablist"
                        aria-label="Filter drivers by verification status"
                        className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl overflow-x-auto max-w-full"
                      >
                        {DRIVER_FILTERS.map((f) => {
                          const selected = driverFilter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setDriverFilter(f.id)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                                selected
                                  ? 'bg-white text-brand-black shadow-xs'
                                  : 'text-muted hover:text-brand-black'
                              }`}
                            >
                              {f.label} ({driverCounts[f.id]})
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative w-full md:w-72">
                        <Search
                          className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={driverSearch}
                          onChange={(e) => setDriverSearch(e.target.value)}
                          placeholder="Search name, phone, plate, DL..."
                          aria-label="Search drivers"
                          className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface-alt rounded-xl text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                        />
                      </div>
                    </div>

                    {filteredDrivers.length === 0 ? (
                      <div className="px-6 py-12 text-center space-y-2">
                        <p className="font-display font-bold text-base text-brand-black">
                          No drivers in this view
                        </p>
                        <p className="text-xs text-muted">
                          Switch filters or clear your search to inspect other driver partners.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-black/8">
                        {filteredDrivers.map((d) => {
                          const hasKyc = Boolean(d.license_number);
                          const isExpanded = expandedDriverId === d.id;
                          const isRejecting = rejectingDriverId === d.id;
                          const isApproved =
                            d.is_verified && d.verification_status === 'approved';
                          const isPending = d.verification_status === 'pending';

                          return (
                            <div key={d.id} className="p-4 sm:p-5 space-y-3">
                              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                <div className="space-y-1.5 min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                    <p className="font-display font-bold text-brand-black text-base">
                                      {d.name}
                                    </p>
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                        isApproved
                                          ? 'text-success'
                                          : isPending
                                          ? 'text-amber-700'
                                          : 'text-danger'
                                      }`}
                                    >
                                      {isApproved && (
                                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                      {isApproved
                                        ? 'Verified'
                                        : isPending
                                        ? hasKyc
                                          ? 'KYC submitted'
                                          : 'Awaiting KYC upload'
                                        : 'Rejected'}
                                    </span>
                                    {Number(d.active_trips) > 0 && (
                                      <span className="text-xs font-semibold text-brand-black">
                                        · On active trip
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted tabular-nums">
                                    <span>{d.email}</span>
                                    {d.phone && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{d.phone}</span>
                                      </>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span>Joined {formatDateShort(d.created_at)}</span>
                                  </div>

                                  {/* Performance & KYC summary */}
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-black pt-0.5 tabular-nums">
                                    <span className="inline-flex items-center gap-1 font-semibold">
                                      <Star
                                        className="w-3.5 h-3.5 fill-brand-yellow text-brand-yellow"
                                        aria-hidden="true"
                                      />
                                      {Number(d.rating_count) > 0
                                        ? `${Number(d.avg_rating).toFixed(1)} (${d.rating_count})`
                                        : 'No ratings'}
                                    </span>
                                    <span aria-hidden="true" className="text-muted">
                                      ·
                                    </span>
                                    <span>
                                      {d.completed_trips || 0} delivered{' '}
                                      {Number(d.completed_trips) === 1 ? 'trip' : 'trips'}
                                    </span>
                                    {hasKyc && (
                                      <>
                                        <span aria-hidden="true" className="text-muted">
                                          ·
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-medium">
                                          <FileText className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                                          DL: {d.license_number}
                                        </span>
                                        <span aria-hidden="true" className="text-muted">
                                          ·
                                        </span>
                                        <span className="font-medium">
                                          {VEHICLE_LABELS[d.vehicle_type] || d.vehicle_type} (
                                          {d.vehicle_number})
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  {d.review_notes && !isApproved && (
                                    <p className="text-xs text-danger pt-0.5">
                                      Review note: {d.review_notes}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap shrink-0">
                                  {(d.license_image_data || d.rc_image_data || hasKyc) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedDriverId(isExpanded ? null : d.id)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-surface-alt hover:bg-black/10 text-brand-black rounded-xl transition whitespace-nowrap"
                                    >
                                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      {isExpanded ? 'Hide KYC' : 'Inspect KYC'}
                                    </button>
                                  )}

                                  {!isApproved && (
                                    <button
                                      type="button"
                                      onClick={() => handleApproveDriver(d)}
                                      disabled={actionLoadingDriverId === d.id}
                                      className="inline-flex items-center gap-1 bg-success hover:opacity-90 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                                    >
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      Approve
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingDriverId(isRejecting ? null : d.id);
                                      setRejectNote(d.review_notes || '');
                                    }}
                                    disabled={actionLoadingDriverId === d.id}
                                    className="inline-flex items-center gap-1 bg-danger/10 hover:bg-danger/20 disabled:opacity-50 text-danger px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                                  >
                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    {isApproved ? 'Revoke' : 'Reject'}
                                  </button>
                                </div>
                              </div>

                              {/* Expanded KYC Inspector */}
                              {isExpanded && (
                                <div className="pt-3 border-t border-black/8 space-y-3">
                                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted tabular-nums">
                                    <span>
                                      ID Proof:{' '}
                                      <strong className="text-brand-black uppercase">
                                        {d.id_proof_type?.replace('_', ' ') || '—'}{' '}
                                        {d.id_proof_number || ''}
                                      </strong>
                                    </span>
                                    <span>
                                      Submitted:{' '}
                                      <strong className="text-brand-black">
                                        {formatDateTime(d.kyc_submitted_at)}
                                      </strong>
                                    </span>
                                  </div>

                                  {(d.license_image_data || d.rc_image_data) ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {d.license_image_data && (
                                        <div className="space-y-1">
                                          <p className="text-[11px] font-semibold text-muted">
                                            Driving License
                                          </p>
                                          <img
                                            src={d.license_image_data}
                                            alt={`${d.name} driving license`}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-44 object-contain bg-surface-alt rounded-xl border border-black/10"
                                          />
                                        </div>
                                      )}
                                      {d.rc_image_data && (
                                        <div className="space-y-1">
                                          <p className="text-[11px] font-semibold text-muted">
                                            Vehicle Registration (RC)
                                          </p>
                                          <img
                                            src={d.rc_image_data}
                                            alt={`${d.name} vehicle RC`}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-44 object-contain bg-surface-alt rounded-xl border border-black/10"
                                          />
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-muted">
                                      No document images uploaded yet.
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Rejection / Revoke Note Form */}
                              {isRejecting && (
                                <div className="pt-3 border-t border-black/8 space-y-2.5">
                                  <label
                                    htmlFor={`reject-note-${d.id}`}
                                    className="block text-xs font-semibold text-brand-black"
                                  >
                                    {isApproved
                                      ? 'Reason for revoking verification'
                                      : 'Reason for rejection (shown to driver so they can resubmit)'}
                                  </label>
                                  <input
                                    id={`reject-note-${d.id}`}
                                    type="text"
                                    maxLength={300}
                                    placeholder="e.g., License photo is blurry, please upload a clearer copy"
                                    value={rejectNote}
                                    onChange={(e) => setRejectNote(e.target.value)}
                                    className="w-full bg-surface-alt rounded-xl px-3.5 py-2 text-xs text-brand-black outline-none border border-transparent focus:border-danger"
                                  />
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setRejectingDriverId(null)}
                                      className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-brand-black"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmRejectDriver(d)}
                                      disabled={actionLoadingDriverId === d.id}
                                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-danger hover:opacity-90 disabled:opacity-50 rounded-xl"
                                    >
                                      {actionLoadingDriverId === d.id
                                        ? 'Saving...'
                                        : isApproved
                                        ? 'Confirm Revoke'
                                        : 'Confirm Reject'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* ====================================================== */}
                {/* TAB 4: CUSTOMERS DIRECTORY                             */}
                {/* ====================================================== */}
                {activeTab === 'customers' && (
                  <section className="bg-white rounded-2xl border border-black/10 overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs font-semibold text-muted tabular-nums">
                        Showing {filteredCustomers.length} of {customers.length} customers
                      </p>

                      <div className="relative w-full sm:w-72">
                        <Search
                          className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={customerSearch}
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          placeholder="Search name, email, phone, code..."
                          aria-label="Search customers"
                          className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface-alt rounded-xl text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                        />
                      </div>
                    </div>

                    {filteredCustomers.length === 0 ? (
                      <div className="px-6 py-12 text-center space-y-1">
                        <p className="font-display font-bold text-base text-brand-black">
                          No customers found
                        </p>
                        <p className="text-xs text-muted">
                          {customerSearch
                            ? 'No customer matched your search query.'
                            : 'Registered customers will appear here.'}
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-black/8 text-[11px] font-display font-bold text-muted bg-surface/60">
                              <th className="py-3 px-5">Customer</th>
                              <th className="py-3 px-4">Contact</th>
                              <th className="py-3 px-4 text-right">Trips</th>
                              <th className="py-3 px-4 text-right">Total Spend</th>
                              <th className="py-3 px-4">Referral Code</th>
                              <th className="py-3 px-5 text-right">Credits</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/8 text-sm">
                            {filteredCustomers.map((c) => (
                              <tr
                                key={c.id}
                                className="hover:bg-surface/60 transition-colors"
                              >
                                <td className="py-3.5 px-5">
                                  <p className="font-display font-bold text-brand-black">
                                    {c.name}
                                  </p>
                                  <p className="text-xs text-muted tabular-nums">
                                    Joined {formatDateShort(c.created_at)}
                                  </p>
                                </td>
                                <td className="py-3.5 px-4 text-xs text-muted">
                                  <p className="text-brand-black font-medium">{c.email}</p>
                                  <p className="tabular-nums">{c.phone || '—'}</p>
                                </td>
                                <td className="py-3.5 px-4 text-right tabular-nums">
                                  <p className="font-display font-bold text-brand-black">
                                    {c.total_bookings || 0}
                                  </p>
                                  <p className="text-xs text-muted">
                                    {c.delivered_bookings || 0} delivered
                                  </p>
                                </td>
                                <td className="py-3.5 px-4 text-right font-display font-bold text-brand-black tabular-nums">
                                  {formatCurrency(c.total_spent)}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-mono text-brand-black tabular-nums">
                                  {c.referral_code || '—'}
                                </td>
                                <td className="py-3.5 px-5 text-right font-display font-bold text-success tabular-nums">
                                  {formatCurrency(c.referral_credits)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* ====================================================== */}
                {/* TAB 5: DRIVER PAYOUTS & PAYROLL                        */}
                {/* ====================================================== */}
                {activeTab === 'payouts' && (
                  <AdminPayoutsPanel
                    payoutsData={payoutsData}
                    onReload={loadData}
                    onFeedback={showSuccessFeedback}
                    onError={setError}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <DriverProfileModal
        bookingId={driverProfileBookingId}
        isOpen={Boolean(driverProfileBookingId)}
        onClose={() => setDriverProfileBookingId(null)}
      />
    </div>
  );
}