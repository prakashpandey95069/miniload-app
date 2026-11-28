import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Landmark,
  Loader2,
  PauseCircle,
  ReceiptText,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import {
  settleDriverPayout,
  settleBatchDriverPayouts,
  updateAdminPayoutStatus,
} from '../services/adminService';

const PAYOUT_METHODS = [
  { id: 'bank_transfer', label: 'Bank Transfer (NEFT/IMPS)' },
  { id: 'imps', label: 'IMPS Instant' },
  { id: 'neft', label: 'NEFT Batch' },
  { id: 'upi', label: 'UPI Payout' },
];

const METHOD_LABELS = {
  bank_transfer: 'Bank Transfer',
  imps: 'IMPS',
  neft: 'NEFT',
  upi: 'UPI',
};

const VEHICLE_LABELS = {
  e_rickshaw: 'E-Rickshaw Loader',
  tata_ace: 'Tata Ace',
  pickup_8ft: '8ft Pickup Truck',
};

const DRIVER_QUEUE_FILTERS = [
  { id: 'pending', label: 'Pending Settlement' },
  { id: 'all', label: 'All Drivers' },
  { id: 'settled', label: 'Settled / ₹0 Due' },
];

const HISTORY_STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'paid', label: 'Paid' },
  { id: 'processing', label: 'Processing' },
  { id: 'on_hold', label: 'On Hold' },
  { id: 'failed', label: 'Failed' },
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
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const triggerCsvDownload = (filename, headers, rows) => {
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

const payoutStatusMeta = (status) => {
  switch (status) {
    case 'paid':
      return { label: 'Paid', colorClass: 'text-success' };
    case 'processing':
      return { label: 'Processing', colorClass: 'text-amber-700' };
    case 'on_hold':
      return { label: 'On Hold', colorClass: 'text-amber-700' };
    case 'failed':
      return { label: 'Failed', colorClass: 'text-danger' };
    default:
      return { label: status || 'Pending', colorClass: 'text-muted' };
  }
};

export default function AdminPayoutsPanel({
  payoutsData,
  onReload,
  onFeedback,
  onError,
}) {
  const summary = payoutsData?.summary || {};
  const driverLedgers = useMemo(
    () => (Array.isArray(payoutsData?.drivers) ? payoutsData.drivers : []),
    [payoutsData]
  );
  const settlements = useMemo(
    () => (Array.isArray(payoutsData?.settlements) ? payoutsData.settlements : []),
    [payoutsData]
  );

  // Sub-view & filter state
  const [subView, setSubView] = useState('queue'); // 'queue' | 'history'
  const [queueFilter, setQueueFilter] = useState('pending');
  const [driverSearch, setDriverSearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all');
  const [historySearch, setHistorySearch] = useState('');

  // Selection & row expansion
  const [selectedDriverIds, setSelectedDriverIds] = useState([]);
  const [expandedDriverId, setExpandedDriverId] = useState(null);

  // Settlement modal state (single or batch)
  const [settleModal, setSettleModal] = useState(null); // { mode: 'single' | 'batch', drivers: [...] }
  const [payoutMethod, setPayoutMethod] = useState('bank_transfer');
  const [initialStatus, setInitialStatus] = useState('paid');
  const [utrReference, setUtrReference] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // History workflow inline action state
  const [editingPayoutId, setEditingPayoutId] = useState(null);
  const [editingAction, setEditingAction] = useState(null); // 'paid' | 'failed'
  const [inlineUtr, setInlineUtr] = useState('');
  const [inlineNote, setInlineNote] = useState('');
  const [updatingPayoutId, setUpdatingPayoutId] = useState(null);

  // Keep Escape key closing modal
  useEffect(() => {
    if (!settleModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submittingPayout) {
        setSettleModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settleModal, submittingPayout]);

  // Clear stale selections if driver pending amounts hit zero after reload
  useEffect(() => {
    const eligibleSet = new Set(
      driverLedgers.filter((d) => Number(d.pending_net_payout) > 0).map((d) => d.driver_id)
    );
    setSelectedDriverIds((prev) => prev.filter((id) => eligibleSet.has(id)));
  }, [driverLedgers]);

  // Derived counts & filters
  const queueCounts = useMemo(() => {
    let pending = 0;
    let settled = 0;
    for (const d of driverLedgers) {
      if (Number(d.pending_net_payout) > 0) pending += 1;
      else settled += 1;
    }
    return { pending, all: driverLedgers.length, settled };
  }, [driverLedgers]);

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    return driverLedgers.filter((d) => {
      if (queueFilter === 'pending' && Number(d.pending_net_payout) <= 0) return false;
      if (queueFilter === 'settled' && Number(d.pending_net_payout) > 0) return false;

      if (!q) return true;
      const haystack = [
        d.name,
        d.email,
        d.phone,
        d.vehicle_number,
        VEHICLE_LABELS[d.vehicle_type] || d.vehicle_type,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [driverLedgers, queueFilter, driverSearch]);

  const eligibleVisibleDriverIds = useMemo(
    () =>
      filteredDrivers
        .filter((d) => Number(d.pending_net_payout) > 0)
        .map((d) => d.driver_id),
    [filteredDrivers]
  );

  const allVisibleEligibleSelected =
    eligibleVisibleDriverIds.length > 0 &&
    eligibleVisibleDriverIds.every((id) => selectedDriverIds.includes(id));

  const selectedDriversObjects = useMemo(
    () => driverLedgers.filter((d) => selectedDriverIds.includes(d.driver_id)),
    [driverLedgers, selectedDriverIds]
  );

  const selectedTotals = useMemo(() => {
    return selectedDriversObjects.reduce(
      (acc, d) => ({
        trips: acc.trips + (Number(d.unsettled_trip_count) || 0),
        grossFare: acc.grossFare + (Number(d.pending_gross_fare) || 0),
        platformFee: acc.platformFee + (Number(d.pending_platform_fee) || 0),
        driverEarnings: acc.driverEarnings + (Number(d.pending_driver_earnings) || 0),
        taxDeduction: acc.taxDeduction + (Number(d.pending_tax_deduction) || 0),
        netAmount: acc.netAmount + (Number(d.pending_net_payout) || 0),
      }),
      {
        trips: 0,
        grossFare: 0,
        platformFee: 0,
        driverEarnings: 0,
        taxDeduction: 0,
        netAmount: 0,
      }
    );
  }, [selectedDriversObjects]);

  const historyCounts = useMemo(() => {
    const counts = { all: settlements.length, paid: 0, processing: 0, on_hold: 0, failed: 0 };
    for (const p of settlements) {
      if (p.status === 'paid') counts.paid += 1;
      else if (p.status === 'processing') counts.processing += 1;
      else if (p.status === 'on_hold') counts.on_hold += 1;
      else if (p.status === 'failed') counts.failed += 1;
    }
    return counts;
  }, [settlements]);

  const filteredSettlements = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return settlements.filter((p) => {
      if (historyFilter !== 'all' && p.status !== historyFilter) return false;
      if (!q) return true;
      const haystack = [
        `PAY-${String(p.id).padStart(4, '0')}`,
        String(p.id),
        p.driver_name,
        p.driver_phone,
        p.driver_vehicle_number,
        p.utr_reference,
        METHOD_LABELS[p.payout_method] || p.payout_method,
        p.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [settlements, historyFilter, historySearch]);

  // Selection toggles
  const toggleSelectDriver = (driverId) => {
    setSelectedDriverIds((prev) =>
      prev.includes(driverId) ? prev.filter((id) => id !== driverId) : [...prev, driverId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleEligibleSelected) {
      setSelectedDriverIds((prev) =>
        prev.filter((id) => !eligibleVisibleDriverIds.includes(id))
      );
    } else {
      setSelectedDriverIds((prev) =>
        Array.from(new Set([...prev, ...eligibleVisibleDriverIds]))
      );
    }
  };

  // Open single or batch settlement modal
  const openSingleSettleModal = (driver) => {
    setPayoutMethod('bank_transfer');
    setInitialStatus('paid');
    setUtrReference('');
    setPayoutNotes('');
    setSettleModal({ mode: 'single', drivers: [driver] });
  };

  const openBatchSettleModal = () => {
    if (selectedDriversObjects.length === 0) return;
    setPayoutMethod('bank_transfer');
    setInitialStatus('paid');
    setUtrReference(`BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`);
    setPayoutNotes('');
    setSettleModal({ mode: 'batch', drivers: selectedDriversObjects });
  };

  // Submit settlement
  const handleConfirmSettlement = async (e) => {
    e.preventDefault();
    if (!settleModal || submittingPayout) return;
    setSubmittingPayout(true);
    onError('');

    try {
      let res;
      if (settleModal.mode === 'single') {
        const target = settleModal.drivers[0];
        res = await settleDriverPayout({
          driverId: target.driver_id,
          payoutMethod,
          status: initialStatus,
          utrReference: utrReference.trim(),
          notes: payoutNotes.trim(),
        });
      } else {
        res = await settleBatchDriverPayouts({
          driverIds: settleModal.drivers.map((d) => d.driver_id),
          payoutMethod,
          status: initialStatus,
          batchReference: utrReference.trim(),
          notes: payoutNotes.trim(),
        });
      }

      setSettleModal(null);
      setSelectedDriverIds([]);
      onFeedback(res?.message || 'Driver settlement processed.');
      await onReload(true);
    } catch (err) {
      onError(err.message || 'Failed to process payout settlement.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  // Workflow transitions in history table
  const handleUpdatePayoutStatus = async (payoutId, status, utr = '', note = '') => {
    setUpdatingPayoutId(payoutId);
    onError('');
    try {
      const res = await updateAdminPayoutStatus(payoutId, {
        status,
        utrReference: utr.trim(),
        notes: note.trim(),
      });
      setEditingPayoutId(null);
      setEditingAction(null);
      setInlineUtr('');
      setInlineNote('');
      onFeedback(res?.message || 'Payout status updated.');
      await onReload(true);
    } catch (err) {
      onError(err.message || 'Failed to update payout status.');
    } finally {
      setUpdatingPayoutId(null);
    }
  };

  // CSV exports
  const handleExportPayrollCsv = () => {
    if (subView === 'history') {
      const headers = [
        'Settlement ID',
        'Created At',
        'Settled At',
        'Status',
        'Driver',
        'Phone',
        'Vehicle',
        'Trips',
        'Gross Fare (INR)',
        'Platform Fee 15% (INR)',
        'Driver Gross (INR)',
        'TDS 1% Tax (INR)',
        'Net Payout (INR)',
        'Method',
        'UTR / Reference',
        'Processed By',
        'Notes',
      ];
      const rows = filteredSettlements.map((p) => [
        `PAY-${String(p.id).padStart(4, '0')}`,
        p.created_at || '',
        p.settled_at || '',
        p.status || '',
        p.driver_name || '',
        p.driver_phone || '',
        p.driver_vehicle_number || '',
        p.trip_count || 0,
        p.gross_fare || 0,
        p.platform_fee || 0,
        p.driver_gross_earnings || 0,
        p.tax_deduction || 0,
        p.net_amount || 0,
        METHOD_LABELS[p.payout_method] || p.payout_method || '',
        p.utr_reference || '',
        p.processed_by_name || '',
        p.notes || '',
      ]);
      triggerCsvDownload(`miniload-settlement-ledger-${historyFilter}.csv`, headers, rows);
      onFeedback(`Exported ${rows.length} settlement records with TDS details.`);
      return;
    }

    const headers = [
      'Driver ID',
      'Driver Name',
      'Email',
      'Phone',
      'Vehicle Plate',
      'KYC Status',
      'Delivered Trips',
      'Unsettled Trips',
      'Total Gross Fare (INR)',
      'Platform Fee 15% (INR)',
      'Total Driver Earnings (INR)',
      'Total TDS 1% (INR)',
      'Pending TDS 1% (INR)',
      'Pending Net Payout (INR)',
      'Total Paid Net (INR)',
      'Last Settled At',
    ];
    const rows = filteredDrivers.map((d) => [
      d.driver_id,
      d.name || '',
      d.email || '',
      d.phone || '',
      d.vehicle_number || '',
      d.verification_status || '',
      d.total_delivered_trips || 0,
      d.unsettled_trip_count || 0,
      d.total_gross_fare || 0,
      d.total_platform_fee || 0,
      d.total_driver_earnings || 0,
      d.total_tax_deduction || 0,
      d.pending_tax_deduction || 0,
      d.pending_net_payout || 0,
      d.settled_net_total || 0,
      d.last_settled_at || '',
    ]);
    triggerCsvDownload(`miniload-driver-payroll-${queueFilter}.csv`, headers, rows);
    onFeedback(`Exported ${rows.length} driver payroll rows to CSV.`);
  };

  const modalTotals = useMemo(() => {
    if (!settleModal) return null;
    return settleModal.drivers.reduce(
      (acc, d) => ({
        trips: acc.trips + (Number(d.unsettled_trip_count) || 0),
        grossFare: acc.grossFare + (Number(d.pending_gross_fare) || 0),
        platformFee: acc.platformFee + (Number(d.pending_platform_fee) || 0),
        driverEarnings: acc.driverEarnings + (Number(d.pending_driver_earnings) || 0),
        taxDeduction: acc.taxDeduction + (Number(d.pending_tax_deduction) || 0),
        netAmount: acc.netAmount + (Number(d.pending_net_payout) || 0),
      }),
      {
        trips: 0,
        grossFare: 0,
        platformFee: 0,
        driverEarnings: 0,
        taxDeduction: 0,
        netAmount: 0,
      }
    );
  }, [settleModal]);

  const feePct = summary.platform_fee_rate_pct ?? 15;
  const tdsPct = summary.tds_tax_rate_pct ?? 1;

  return (
    <div className="space-y-5">
      {/* 4-Column Payroll Financial KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-black/10 p-5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Driver Gross Earnings</span>
            <IndianRupee className="w-4 h-4 text-brand-black" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
            {formatCurrency(summary.total_driver_earnings)}
          </p>
          <p className="text-xs text-muted mt-1.5 tabular-nums">
            Gross {formatCurrency(summary.total_gross_fare)} · Fee {formatCurrency(summary.total_platform_fee)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/10 p-5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Pending Settlements</span>
            <Clock className="w-4 h-4 text-amber-700" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl text-amber-700 mt-2 tabular-nums">
            {formatCurrency(summary.pending_net_settlements)}
          </p>
          <p className="text-xs text-muted mt-1.5 tabular-nums">
            {summary.pending_drivers_count ?? 0} driver{(summary.pending_drivers_count ?? 0) === 1 ? '' : 's'} ·{' '}
            {summary.unsettled_trips_count ?? 0} unsettled trips
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/10 p-5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Tax Deducted ({tdsPct}% TDS)</span>
            <ReceiptText className="w-4 h-4 text-brand-black" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl text-brand-black mt-2 tabular-nums">
            {formatCurrency(summary.total_tax_deductions)}
          </p>
          <p className="text-xs text-muted mt-1.5 tabular-nums">
            Withheld {formatCurrency(summary.settled_tax_deductions)} · Accrued{' '}
            {formatCurrency(summary.pending_tax_deductions)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/10 p-5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Disbursed Payroll</span>
            <Landmark className="w-4 h-4 text-success" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl text-success mt-2 tabular-nums">
            {formatCurrency(summary.total_disbursed_net)}
          </p>
          <p className="text-xs text-muted mt-1.5 tabular-nums">
            {summary.paid_payouts_count ?? 0} settled · In queue{' '}
            {formatCurrency((Number(summary.processing_net_amount) || 0) + (Number(summary.on_hold_net_amount) || 0))}
          </p>
        </div>
      </div>

      {/* Sub-view Switcher + Payroll Rate Policy + Export */}
      <div className="bg-white rounded-2xl border border-black/10 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-black/8 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div
              role="tablist"
              aria-label="Payout views"
              className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subView === 'queue'}
                onClick={() => setSubView('queue')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  subView === 'queue'
                    ? 'bg-white text-brand-black shadow-xs'
                    : 'text-muted hover:text-brand-black'
                }`}
              >
                Driver Earnings ({queueCounts.pending} due)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subView === 'history'}
                onClick={() => setSubView('history')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  subView === 'history'
                    ? 'bg-white text-brand-black shadow-xs'
                    : 'text-muted hover:text-brand-black'
                }`}
              >
                Settlement &amp; Tax Ledger ({settlements.length})
              </button>
            </div>

            <p className="text-xs text-muted tabular-nums">
              Commission {feePct}% <span aria-hidden="true">·</span> Driver share {100 - feePct}%{' '}
              <span aria-hidden="true">·</span> TDS {tdsPct}% u/s 194-O
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {subView === 'queue' && selectedDriversObjects.length > 0 && (
              <button
                type="button"
                onClick={openBatchSettleModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 rounded-xl transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-yellow"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="tabular-nums">
                  Settle {selectedDriversObjects.length} Selected ({formatCurrency(selectedTotals.netAmount)})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportPayrollCsv}
              disabled={
                subView === 'queue'
                  ? filteredDrivers.length === 0
                  : filteredSettlements.length === 0
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/10 rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-yellow"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{subView === 'history' ? 'Export Tax Ledger CSV' : 'Export Payroll CSV'}</span>
            </button>
          </div>
        </div>

        {/* ============================================================ */}
        {/* SUB-VIEW 1: DRIVER EARNINGS & PENDING SETTLEMENTS QUEUE      */}
        {/* ============================================================ */}
        {subView === 'queue' && (
          <>
            <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter driver payroll queue"
                className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl overflow-x-auto max-w-full"
              >
                {DRIVER_QUEUE_FILTERS.map((f) => {
                  const selected = queueFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setQueueFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-white text-brand-black shadow-xs'
                          : 'text-muted hover:text-brand-black'
                      }`}
                    >
                      {f.label}{' '}
                      <span className="text-[11px] opacity-70 tabular-nums">
                        ({queueCounts[f.id] ?? 0})
                      </span>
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
                  placeholder="Search driver, phone, plate..."
                  aria-label="Search drivers in payroll"
                  className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface-alt rounded-xl text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>
            </div>

            {filteredDrivers.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-1.5">
                <p className="font-display font-bold text-base text-brand-black">
                  {queueFilter === 'pending' && !driverSearch
                    ? 'All driver payouts are settled'
                    : 'No matching driver accounts'}
                </p>
                <p className="text-xs text-muted max-w-md mx-auto">
                  {queueFilter === 'pending' && !driverSearch
                    ? 'New delivered trips will automatically appear here with 15% platform fee and 1% TDS deductions calculated.'
                    : 'Try switching the queue filter or clearing your search query.'}
                </p>
                {queueFilter === 'pending' && driverLedgers.length > 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setQueueFilter('all')}
                      className="px-3.5 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/10 rounded-xl transition"
                    >
                      View all {driverLedgers.length} drivers
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/8 text-[11px] font-display font-bold text-muted bg-surface/60">
                      <th className="py-3 pl-5 pr-2 w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleEligibleSelected}
                          disabled={eligibleVisibleDriverIds.length === 0}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all drivers with pending payouts"
                          className="w-4 h-4 rounded accent-brand-black cursor-pointer disabled:opacity-40"
                        />
                      </th>
                      <th className="py-3 px-3">Driver Partner</th>
                      <th className="py-3 px-3 text-right">Trips</th>
                      <th className="py-3 px-3 text-right">Pending Gross</th>
                      <th className="py-3 px-3 text-right">Fee ({feePct}%)</th>
                      <th className="py-3 px-3 text-right">TDS ({tdsPct}%)</th>
                      <th className="py-3 px-3 text-right">Net Payable</th>
                      <th className="py-3 px-3 text-right">Settled Total</th>
                      <th className="py-3 pl-3 pr-5 text-right">Payroll Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8 text-sm">
                    {filteredDrivers.map((d) => {
                      const hasPending = Number(d.pending_net_payout) > 0;
                      const isChecked = selectedDriverIds.includes(d.driver_id);
                      const isExpanded = expandedDriverId === d.driver_id;

                      return (
                        <React.Fragment key={d.driver_id}>
                          <tr className="hover:bg-surface/60 transition-colors">
                            <td className="py-3.5 pl-5 pr-2 align-middle">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={!hasPending}
                                onChange={() => toggleSelectDriver(d.driver_id)}
                                aria-label={`Select ${d.name} for batch settlement`}
                                className="w-4 h-4 rounded accent-brand-black cursor-pointer disabled:opacity-30"
                              />
                            </td>

                            <td className="py-3.5 px-3 align-middle">
                              <p className="font-display font-bold text-brand-black">
                                {d.name}
                              </p>
                              <p className="text-xs text-muted tabular-nums">
                                {d.vehicle_number || 'No plate'} <span aria-hidden="true">·</span>{' '}
                                {d.phone || d.email} <span aria-hidden="true">·</span>{' '}
                                <span
                                  className={
                                    d.is_verified ? 'text-success font-medium' : 'text-amber-700 font-medium'
                                  }
                                >
                                  {d.is_verified ? 'Verified' : 'KYC Pending'}
                                </span>
                              </p>
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle tabular-nums">
                              <p className="font-display font-bold text-brand-black">
                                {d.unsettled_trip_count}
                              </p>
                              <p className="text-[11px] text-muted">
                                of {d.total_delivered_trips} total
                              </p>
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle tabular-nums">
                              <p className="font-medium text-brand-black">
                                {formatCurrency(d.pending_gross_fare)}
                              </p>
                              {hasPending && (
                                <p className="text-[11px] text-muted">
                                  Online {formatCurrency(d.pending_online_fare)} · Cash{' '}
                                  {formatCurrency(d.pending_cash_fare)}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle text-xs text-muted tabular-nums">
                              {hasPending ? `−${formatCurrency(d.pending_platform_fee)}` : '—'}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle text-xs text-muted tabular-nums">
                              {hasPending ? `−${formatCurrency(d.pending_tax_deduction)}` : '—'}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle tabular-nums">
                              <p
                                className={`font-display font-extrabold ${
                                  hasPending ? 'text-amber-700' : 'text-muted'
                                }`}
                              >
                                {formatCurrency(d.pending_net_payout)}
                              </p>
                              {Number(d.processing_net_total) > 0 && (
                                <p className="text-[11px] text-muted">
                                  {formatCurrency(d.processing_net_total)} in queue
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle tabular-nums">
                              <p className="font-display font-bold text-success">
                                {formatCurrency(d.settled_net_total)}
                              </p>
                              <p className="text-[11px] text-muted">
                                {d.last_settled_at ? `Last ${formatDateShort(d.last_settled_at)}` : 'Never settled'}
                              </p>
                            </td>

                            <td className="py-3.5 pl-3 pr-5 text-right align-middle">
                              <div className="inline-flex items-center justify-end gap-2">
                                {d.unsettled_trips && d.unsettled_trips.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedDriverId(isExpanded ? null : d.driver_id)
                                    }
                                    aria-expanded={isExpanded}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-surface-alt hover:bg-black/10 text-brand-black whitespace-nowrap"
                                  >
                                    <span>Trips</span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={!hasPending}
                                  onClick={() => openSingleSettleModal(d)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-display font-bold bg-brand-yellow text-brand-black hover:brightness-95 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-brand-yellow"
                                >
                                  <span>Settle</span>
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expandable Trip-Level Earnings & Tax Breakdown */}
                          {isExpanded && d.unsettled_trips && d.unsettled_trips.length > 0 && (
                            <tr className="bg-surface/60">
                              <td colSpan={9} className="px-5 py-4">
                                <div className="space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <p className="font-display font-bold text-brand-black">
                                      Unsettled Delivered Trips for {d.name} ({d.unsettled_trip_count})
                                    </p>
                                    <p className="text-muted tabular-nums">
                                      Driver gross {formatCurrency(d.pending_driver_earnings)} − TDS{' '}
                                      {formatCurrency(d.pending_tax_deduction)} = Net{' '}
                                      <span className="font-semibold text-brand-black">
                                        {formatCurrency(d.pending_net_payout)}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="overflow-x-auto border border-black/8 rounded-xl bg-white">
                                    <table className="w-full text-left border-collapse text-xs">
                                      <thead>
                                        <tr className="border-b border-black/8 text-[11px] font-display font-bold text-muted">
                                          <th className="py-2 px-3">Booking</th>
                                          <th className="py-2 px-3">Route &amp; Customer</th>
                                          <th className="py-2 px-3">Collection</th>
                                          <th className="py-2 px-3 text-right">Fare</th>
                                          <th className="py-2 px-3 text-right">Fee</th>
                                          <th className="py-2 px-3 text-right">TDS</th>
                                          <th className="py-2 px-3 text-right">Net</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-black/6 tabular-nums">
                                        {d.unsettled_trips.map((t) => (
                                          <tr key={t.id}>
                                            <td className="py-2 px-3 font-mono font-semibold text-brand-black whitespace-nowrap">
                                              #{t.id} · {formatDateShort(t.created_at)}
                                            </td>
                                            <td className="py-2 px-3 text-muted max-w-xs truncate">
                                              <span className="text-brand-black font-medium">
                                                {t.customer_name}
                                              </span>{' '}
                                              · {t.pickup_address} → {t.drop_address}
                                            </td>
                                            <td className="py-2 px-3 text-muted capitalize whitespace-nowrap">
                                              {t.payment_method || 'cash'} ({t.payment_status || 'pending'})
                                            </td>
                                            <td className="py-2 px-3 text-right text-brand-black">
                                              {formatCurrency(t.gross_fare)}
                                            </td>
                                            <td className="py-2 px-3 text-right text-muted">
                                              −{formatCurrency(t.platform_fee)}
                                            </td>
                                            <td className="py-2 px-3 text-right text-muted">
                                              −{formatCurrency(t.tax_deduction)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-display font-bold text-brand-black">
                                              {formatCurrency(t.net_amount)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ============================================================ */}
        {/* SUB-VIEW 2: SETTLEMENT HISTORY & TAX LEDGER                  */}
        {/* ============================================================ */}
        {subView === 'history' && (
          <>
            <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter settlements by status"
                className="inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl overflow-x-auto max-w-full"
              >
                {HISTORY_STATUS_FILTERS.map((f) => {
                  const selected = historyFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setHistoryFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-white text-brand-black shadow-xs'
                          : 'text-muted hover:text-brand-black'
                      }`}
                    >
                      {f.label}{' '}
                      <span className="text-[11px] opacity-70 tabular-nums">
                        ({historyCounts[f.id] ?? 0})
                      </span>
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
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search PAY ID, driver, UTR..."
                  aria-label="Search settlement history"
                  className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface-alt rounded-xl text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>
            </div>

            {filteredSettlements.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-1.5">
                <p className="font-display font-bold text-base text-brand-black">
                  No settlement records yet
                </p>
                <p className="text-xs text-muted max-w-md mx-auto">
                  {historySearch || historyFilter !== 'all'
                    ? 'No payout records matched your current filter.'
                    : 'Once you settle pending driver earnings, each payout receipt and TDS tax record will be logged here.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/8 text-[11px] font-display font-bold text-muted bg-surface/60">
                      <th className="py-3 px-5">Settlement</th>
                      <th className="py-3 px-3">Driver</th>
                      <th className="py-3 px-3 text-right">Trips</th>
                      <th className="py-3 px-3 text-right">Gross / Fee</th>
                      <th className="py-3 px-3 text-right">TDS ({tdsPct}%)</th>
                      <th className="py-3 px-3 text-right">Net Disbursed</th>
                      <th className="py-3 px-3">Method &amp; UTR</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Workflow</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8 text-sm">
                    {filteredSettlements.map((p) => {
                      const meta = payoutStatusMeta(p.status);
                      const isMutable = p.status === 'processing' || p.status === 'on_hold';
                      const isEditingThis = editingPayoutId === p.id;
                      const isBusy = updatingPayoutId === p.id;

                      return (
                        <React.Fragment key={p.id}>
                          <tr className="hover:bg-surface/60 transition-colors">
                            <td className="py-3.5 px-5 align-middle tabular-nums whitespace-nowrap">
                              <p className="font-mono font-bold text-xs text-brand-black">
                                PAY-{String(p.id).padStart(4, '0')}
                              </p>
                              <p className="text-[11px] text-muted">
                                {formatDateTime(p.settled_at || p.created_at)}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 align-middle">
                              <p className="font-display font-bold text-brand-black">
                                {p.driver_name}
                              </p>
                              <p className="text-xs text-muted tabular-nums">
                                {p.driver_vehicle_number || p.driver_phone || '—'}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle font-display font-bold text-brand-black tabular-nums">
                              {p.trip_count}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle tabular-nums">
                              <p className="font-medium text-brand-black">
                                {formatCurrency(p.gross_fare)}
                              </p>
                              <p className="text-[11px] text-muted">
                                Fee −{formatCurrency(p.platform_fee)}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle text-xs font-medium text-muted tabular-nums">
                              −{formatCurrency(p.tax_deduction)}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle font-display font-extrabold text-brand-black tabular-nums">
                              {formatCurrency(p.net_amount)}
                            </td>

                            <td className="py-3.5 px-3 align-middle text-xs">
                              <p className="font-semibold text-brand-black">
                                {METHOD_LABELS[p.payout_method] || p.payout_method}
                              </p>
                              <p className="font-mono text-[11px] text-muted tabular-nums">
                                {p.utr_reference || 'Awaiting UTR'}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 align-middle">
                              <p className={`text-xs font-display font-bold ${meta.colorClass}`}>
                                {meta.label}
                              </p>
                              {p.notes && (
                                <p className="text-[11px] text-muted max-w-[160px] truncate" title={p.notes}>
                                  {p.notes}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-5 text-right align-middle">
                              {isMutable ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setEditingPayoutId(p.id);
                                      setEditingAction('paid');
                                      setInlineUtr(p.utr_reference || `UTR${Date.now().toString().slice(-8)}`);
                                      setInlineNote('');
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-success text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Mark Paid</span>
                                  </button>

                                  {p.status === 'processing' ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdatePayoutStatus(p.id, 'on_hold', '', 'Held for payroll review')
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-surface-alt hover:bg-black/10 text-brand-black disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Hold</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdatePayoutStatus(p.id, 'processing', '', 'Released to processing')
                                      }
                                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-surface-alt hover:bg-black/10 text-brand-black disabled:opacity-50 whitespace-nowrap"
                                    >
                                      Resume
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setEditingPayoutId(p.id);
                                      setEditingAction('failed');
                                      setInlineUtr('');
                                      setInlineNote('Bank transfer failed — returned to pending queue');
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-danger bg-danger/10 hover:bg-danger/15 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Fail
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-muted whitespace-nowrap">
                                  {p.status === 'paid' ? 'Closed' : 'Trips released'}
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Inline Workflow Action Bar (Confirm Paid or Confirm Failed) */}
                          {isEditingThis && (
                            <tr className="bg-surface/70">
                              <td colSpan={9} className="px-5 py-3.5">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2.5">
                                    {editingAction === 'paid' ? (
                                      <>
                                        <label
                                          htmlFor={`utr-input-${p.id}`}
                                          className="text-xs font-display font-bold text-brand-black whitespace-nowrap"
                                        >
                                          Bank UTR / Ref:
                                        </label>
                                        <input
                                          id={`utr-input-${p.id}`}
                                          type="text"
                                          maxLength={64}
                                          value={inlineUtr}
                                          onChange={(e) => setInlineUtr(e.target.value)}
                                          placeholder="Enter bank UTR or UPI reference"
                                          className="flex-1 max-w-xs bg-white border border-black/15 rounded-xl px-3 py-1.5 text-xs font-mono text-brand-black outline-none focus:border-brand-yellow"
                                        />
                                      </>
                                    ) : (
                                      <>
                                        <label
                                          htmlFor={`fail-note-${p.id}`}
                                          className="text-xs font-display font-bold text-danger whitespace-nowrap"
                                        >
                                          Failure reason (releases {p.trip_count} trip{p.trip_count === 1 ? '' : 's'} back to Pending):
                                        </label>
                                        <input
                                          id={`fail-note-${p.id}`}
                                          type="text"
                                          maxLength={300}
                                          value={inlineNote}
                                          onChange={(e) => setInlineNote(e.target.value)}
                                          className="flex-1 max-w-md bg-white border border-black/15 rounded-xl px-3 py-1.5 text-xs text-brand-black outline-none focus:border-danger"
                                        />
                                      </>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-end gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPayoutId(null);
                                        setEditingAction(null);
                                      }}
                                      className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-brand-black"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdatePayoutStatus(
                                          p.id,
                                          editingAction,
                                          editingAction === 'paid' ? inlineUtr : '',
                                          editingAction === 'failed' ? inlineNote : ''
                                        )
                                      }
                                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white disabled:opacity-50 ${
                                        editingAction === 'paid' ? 'bg-success' : 'bg-danger'
                                      }`}
                                    >
                                      {isBusy ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                      ) : editingAction === 'paid' ? (
                                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                      <span>
                                        {editingAction === 'paid'
                                          ? 'Confirm Disbursement'
                                          : 'Confirm Failure'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* ============================================================ */}
      {/* SINGLE & BATCH SETTLEMENT MODAL                              */}
      {/* ============================================================ */}
      {settleModal && modalTotals && (
        <div
          className="fixed inset-0 z-[1250] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settle-payout-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingPayout) {
              setSettleModal(null);
            }
          }}
        >
          <div className="bg-white w-full max-w-lg rounded-2xl border border-black/15 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-black/8 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted">
                  {settleModal.mode === 'batch' ? 'Batch Payroll Run' : 'Driver Settlement'}
                </p>
                <h2
                  id="settle-payout-title"
                  className="font-display font-extrabold text-lg text-brand-black"
                >
                  {settleModal.mode === 'batch'
                    ? `Settle ${settleModal.drivers.length} Drivers`
                    : settleModal.drivers[0].name}
                </h2>
              </div>
              <button
                type="button"
                disabled={submittingPayout}
                onClick={() => setSettleModal(null)}
                aria-label="Close settlement dialog"
                className="p-2 rounded-xl text-muted hover:text-brand-black hover:bg-surface-alt transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettlement} className="p-5 space-y-4">
              {/* Itemized Financial Breakdown */}
              <div className="rounded-xl bg-surface-alt p-4 space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Unsettled delivered trips</span>
                  <span className="font-semibold text-brand-black">{modalTotals.trips}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Gross trip fares</span>
                  <span className="font-semibold text-brand-black">
                    {formatCurrency(modalTotals.grossFare)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Platform commission ({feePct}%)</span>
                  <span className="text-muted">−{formatCurrency(modalTotals.platformFee)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Driver gross earnings</span>
                  <span className="font-semibold text-brand-black">
                    {formatCurrency(modalTotals.driverEarnings)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Statutory TDS deduction ({tdsPct}% u/s 194-O)</span>
                  <span className="text-danger font-medium">
                    −{formatCurrency(modalTotals.taxDeduction)}
                  </span>
                </div>
                <div className="pt-2 border-t border-black/10 flex items-center justify-between text-sm">
                  <span className="font-display font-bold text-brand-black">
                    Net Disbursement Payable
                  </span>
                  <span className="font-display font-extrabold text-lg text-success">
                    {formatCurrency(modalTotals.netAmount)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="payout-method"
                    className="block text-xs font-display font-bold text-brand-black"
                  >
                    Payout Rail
                  </label>
                  <select
                    id="payout-method"
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value)}
                    className="w-full bg-surface-alt rounded-xl px-3 py-2.5 text-xs font-medium text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                  >
                    {PAYOUT_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="payout-status"
                    className="block text-xs font-display font-bold text-brand-black"
                  >
                    Workflow Stage
                  </label>
                  <select
                    id="payout-status"
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value)}
                    className="w-full bg-surface-alt rounded-xl px-3 py-2.5 text-xs font-medium text-brand-black outline-none border border-transparent focus:border-brand-yellow"
                  >
                    <option value="paid">Disburse &amp; Mark Paid Now</option>
                    <option value="processing">Queue as Processing (Awaiting Bank)</option>
                    <option value="on_hold">Place On Hold (Compliance Review)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="payout-utr"
                  className="block text-xs font-display font-bold text-brand-black"
                >
                  {settleModal.mode === 'batch'
                    ? 'Batch Reference Prefix (optional)'
                    : 'Bank UTR / UPI Reference (optional)'}
                </label>
                <input
                  id="payout-utr"
                  type="text"
                  maxLength={64}
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value)}
                  placeholder={
                    initialStatus === 'paid'
                      ? 'Leave blank to auto-generate MLPAY reference'
                      : 'Add once bank confirms disbursement'
                  }
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs font-mono text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="payout-notes"
                  className="block text-xs font-display font-bold text-brand-black"
                >
                  Accounting Notes (optional)
                </label>
                <input
                  id="payout-notes"
                  type="text"
                  maxLength={300}
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="e.g., Weekly Friday payroll cycle"
                  className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs text-brand-black placeholder:text-muted outline-none border border-transparent focus:border-brand-yellow"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submittingPayout}
                  onClick={() => setSettleModal(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-muted hover:text-brand-black hover:bg-surface-alt transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 disabled:opacity-50 transition focus-visible:outline-2 focus-visible:outline-brand-yellow"
                >
                  {submittingPayout ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />
                      <span className="tabular-nums">
                        {initialStatus === 'paid'
                          ? `Confirm & Pay ${formatCurrency(modalTotals.netAmount)}`
                          : initialStatus === 'processing'
                          ? `Queue ${formatCurrency(modalTotals.netAmount)}`
                          : `Hold ${formatCurrency(modalTotals.netAmount)}`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
