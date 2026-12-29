import React from 'react';
import { Printer, X, CheckCircle2, FileText } from 'lucide-react';

const VEHICLE_LABELS = {
  e_rickshaw: 'E-Rickshaw Loader (up to 300 kg)',
  tata_ace: 'Tata Ace Mini-Truck (up to 750 kg)',
  pickup_8ft: 'Pickup 8ft Truck (up to 1,200 kg)',
};

const formatInr = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function GstInvoiceModal({ booking, onClose }) {
  if (!booking) return null;

  const totalAmount = Math.max(0, Number(booking.estimated_fare) || 0);
  // 5% GTA / Road Goods Transport GST inclusive breakdown (SAC 996511)
  const taxableValue = Number((totalAmount / 1.05).toFixed(2));
  const totalGst = Number((totalAmount - taxableValue).toFixed(2));
  const cgst = Number((totalGst / 2).toFixed(2));
  const sgst = Number((totalGst - cgst).toFixed(2));

  const invoiceNumber = `ML-INV-${String(booking.id).padStart(5, '0')}`;
  const issuedDate = booking.paid_at || booking.created_at;
  const formattedDate = issuedDate
    ? new Date(issuedDate).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'N/A';

  const referralDiscount = Number(booking.referral_discount) || 0;
  const penaltyApplied = Number(booking.penalty_applied_inr) || 0;
  const nightSurge = Number(booking.night_surge) || 0;
  const loadingHelpFee = Number(booking.loading_help_fee) || 0;
  const tollCharge = Number(booking.toll_charge) || 0;
  const baseServiceValue = Math.max(
    0,
    taxableValue - (nightSurge + loadingHelpFee + tollCharge + penaltyApplied) / 1.05
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tax Invoice for Booking #${booking.id}`}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 print:static print:bg-white print:p-0"
    >
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto print:shadow-none print:rounded-none print:max-h-none print:max-w-full">
        {/* Top Action Bar (hidden on print) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 print:hidden">
          <div className="flex items-center gap-2 text-brand-black font-display font-bold text-sm">
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Tax Invoice Preview</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-black text-white text-xs font-display font-bold hover:bg-black/90 transition"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-brand-black hover:bg-black/5 transition"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div className="p-6 sm:p-8 space-y-6 text-brand-black">
          <div className="flex items-start justify-between gap-4 border-b border-black/10 pb-5">
            <div>
              <h2 className="font-display font-extrabold text-2xl tracking-tight">
                MiniLoad Logistics
              </h2>
              <p className="text-xs text-muted mt-1">
                Local Goods Transport &amp; Dispatch Platform
              </p>
              <p className="text-xs text-muted mt-0.5">
                SAC Code: <strong>996511</strong> (Road Goods Transport)
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="font-display font-bold text-sm text-brand-black">
                TAX INVOICE
              </p>
              <p className="mt-1 font-mono font-semibold">{invoiceNumber}</p>
              <p className="text-muted mt-0.5">Booking #{booking.id}</p>
              <p className="text-muted mt-0.5">{formattedDate}</p>
            </div>
          </div>

          {/* Route & Goods Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-surface-alt rounded-2xl p-4">
            <div className="space-y-1">
              <p className="font-semibold text-muted uppercase tracking-wider text-[10px]">
                Pickup
              </p>
              <p className="text-brand-black leading-snug">{booking.pickup_address}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-muted uppercase tracking-wider text-[10px]">
                Drop-off
              </p>
              <p className="text-brand-black leading-snug">{booking.drop_address}</p>
            </div>
            <div>
              <span className="text-muted">Vehicle: </span>
              <span className="font-semibold">
                {VEHICLE_LABELS[booking.vehicle_type] || booking.vehicle_type}
              </span>
            </div>
            <div>
              <span className="text-muted">Cargo: </span>
              <span className="font-semibold">
                {booking.goods_category} · {booking.approx_weight} kg
                {booking.is_fragile ? ' (Fragile)' : ''}
              </span>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-black/15 text-muted text-left">
                  <th className="py-2 font-semibold">Description</th>
                  <th className="py-2 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6 tabular-nums">
                <tr>
                  <td className="py-2.5">
                    Goods transport freight charge (excl. GST)
                  </td>
                  <td className="py-2.5 text-right">{formatInr(baseServiceValue)}</td>
                </tr>
                {nightSurge > 0 && (
                  <tr>
                    <td className="py-2">Night surge charge (10 PM – 6 AM IST)</td>
                    <td className="py-2 text-right">{formatInr(nightSurge / 1.05)}</td>
                  </tr>
                )}
                {loadingHelpFee > 0 && (
                  <tr>
                    <td className="py-2">Loading / unloading helper fee</td>
                    <td className="py-2 text-right">{formatInr(loadingHelpFee / 1.05)}</td>
                  </tr>
                )}
                {tollCharge > 0 && (
                  <tr>
                    <td className="py-2">Estimated highway toll charge</td>
                    <td className="py-2 text-right">{formatInr(tollCharge / 1.05)}</td>
                  </tr>
                )}
                {penaltyApplied > 0 && (
                  <tr>
                    <td className="py-2">Prior late-cancellation fee adjustment</td>
                    <td className="py-2 text-right">{formatInr(penaltyApplied / 1.05)}</td>
                  </tr>
                )}
                {referralDiscount > 0 && (
                  <tr className="text-success">
                    <td className="py-2">Referral credit discount</td>
                    <td className="py-2 text-right">−{formatInr(referralDiscount)}</td>
                  </tr>
                )}
                <tr className="text-muted">
                  <td className="py-2">Taxable Value</td>
                  <td className="py-2 text-right font-semibold">{formatInr(taxableValue)}</td>
                </tr>
                <tr className="text-muted">
                  <td className="py-2">CGST (2.5%)</td>
                  <td className="py-2 text-right">{formatInr(cgst)}</td>
                </tr>
                <tr className="text-muted">
                  <td className="py-2">SGST (2.5%)</td>
                  <td className="py-2 text-right">{formatInr(sgst)}</td>
                </tr>
                <tr className="font-display font-extrabold text-sm text-brand-black border-t border-black/20">
                  <td className="py-3">Total Invoice Value (incl. 5% GST)</td>
                  <td className="py-3 text-right">{formatInr(totalAmount)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment Meta */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/10 text-xs">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
              <span>
                Status: {String(booking.payment_status || 'pending').toUpperCase()}
              </span>
              {booking.payment_method && (
                <span className="text-muted">
                  · {String(booking.payment_method).toUpperCase()}
                </span>
              )}
            </div>
            {(booking.payment_transaction_id || booking.payment_reference) && (
              <p className="font-mono text-[11px] text-muted">
                Ref: {booking.payment_transaction_id || booking.payment_reference}
              </p>
            )}
          </div>

          <p className="text-[11px] text-muted leading-relaxed">
            This is a computer-generated invoice for local goods transport services.
            Report any fare or cargo issues within 48 hours via your MiniLoad dashboard
            support ticket form.
          </p>
        </div>
      </div>
    </div>
  );
}
