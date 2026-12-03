import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
  X,
} from "lucide-react";
import { getBookingDriverProfile } from "../services/bookingService";

const getInitials = (name) => {
  if (!name) return "DR";
  const parts = String(name).trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
};

const formatMemberSince = (isoString) => {
  if (!isoString) return "Verified MiniLoad Partner";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Verified MiniLoad Partner";
  return `Partner since ${date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  })}`;
};

const formatReviewDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const sanitizeTelHref = (phone) => {
  if (!phone) return null;
  const cleaned = String(phone).replace(/[^+\d]/g, "");
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
};

export default function DriverProfileModal({
  bookingId,
  isOpen,
  onClose,
  initialDriver = null,
}) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedPhone, setCopiedPhone] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError("");
    try {
      const data = await getBookingDriverProfile(bookingId);
      setProfile(data?.driver || null);
    } catch (err) {
      setError(err.message || "Could not load driver profile.");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    if (!isOpen || !bookingId) return undefined;
    setProfile(null);
    setCopiedPhone(false);
    loadProfile();
    return undefined;
  }, [isOpen, bookingId, loadProfile]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = profile?.name || initialDriver?.name || "MiniLoad Driver";
  const displayPhone = profile?.phone || initialDriver?.phone || null;
  const telHref = sanitizeTelHref(displayPhone);
  const isVerified = profile ? Boolean(profile.isVerified) : true;
  const avgRating = Number(profile?.avgRating) || 0;
  const ratingCount = Number(profile?.ratingCount) || 0;
  const completedTrips = Number(profile?.completedTrips) || 0;
  const vehicle = profile?.vehicle || null;
  const reviews = Array.isArray(profile?.recentReviews)
    ? profile.recentReviews
    : [];

  const handleCopyPhone = async () => {
    if (!displayPhone) return;
    try {
      await navigator.clipboard.writeText(displayPhone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2200);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="driver-profile-modal-title"
        className="w-full sm:max-w-md max-h-[90vh] flex flex-col bg-white border border-black/10 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Top Dark Identity Header */}
        <div className="bg-brand-black text-white px-5 pt-5 pb-5 relative shrink-0 border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close driver profile"
            className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center justify-center transition focus-visible:outline-2 focus-visible:outline-brand-yellow"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-3.5 pr-10">
            <div className="w-14 h-14 rounded-2xl bg-brand-yellow text-brand-black font-display font-extrabold text-lg flex items-center justify-center shrink-0">
              {getInitials(displayName)}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2
                  id="driver-profile-modal-title"
                  className="font-display font-extrabold text-lg text-white leading-tight truncate"
                >
                  {displayName}
                </h2>
                {isVerified && (
                  <ShieldCheck
                    className="w-4 h-4 text-success shrink-0"
                    aria-label="Verified driver"
                  />
                )}
              </div>

              <div className="flex items-center gap-2 mt-1 text-xs text-white/70 flex-wrap">
                <span className="inline-flex items-center gap-1 font-semibold text-brand-yellow">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {isVerified ? "KYC Verified Partner" : "Partner Verification Pending"}
                </span>
              </div>

              <p className="text-[11px] text-white/55 mt-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{formatMemberSince(profile?.memberSince)}</span>
                {bookingId && <span>· Trip #{bookingId}</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="grid grid-cols-3 gap-2.5">
                {[1, 2, 3].map((box) => (
                  <div key={box} className="h-18 rounded-2xl bg-surface-alt" />
                ))}
              </div>
              <div className="h-24 rounded-2xl bg-surface-alt" />
              <div className="h-20 rounded-2xl bg-surface-alt" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-2xl bg-danger/10 border border-danger/20 p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5 text-danger text-sm">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={loadProfile}
                className="inline-flex items-center gap-1.5 text-xs font-display font-bold px-3.5 py-2 rounded-xl bg-brand-black text-white hover:opacity-90 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Trust Stats Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-surface-alt p-3 text-center">
                  <div className="flex items-center justify-center gap-1 font-display font-extrabold text-lg text-brand-black tabular-nums">
                    <Star
                      className="w-4 h-4 fill-brand-yellow text-brand-yellow shrink-0"
                      aria-hidden="true"
                    />
                    <span>{ratingCount > 0 ? avgRating.toFixed(1) : "New"}</span>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 tabular-nums">
                    {ratingCount === 1
                      ? "1 rating"
                      : ratingCount > 1
                      ? `${ratingCount} ratings`
                      : "No ratings yet"}
                  </p>
                </div>

                <div className="rounded-2xl bg-surface-alt p-3 text-center">
                  <p className="font-display font-extrabold text-lg text-brand-black tabular-nums">
                    {completedTrips}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {completedTrips === 1 ? "Completed trip" : "Completed trips"}
                  </p>
                </div>

                <div className="rounded-2xl bg-surface-alt p-3 text-center">
                  <div className="flex items-center justify-center gap-1 font-display font-extrabold text-sm text-success h-7">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isVerified ? "Verified" : "Pending"}</span>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5">
                    ID &amp; RC checked
                  </p>
                </div>
              </div>

              {/* Vehicle Details Card */}
              {vehicle && (
                <div className="rounded-2xl border border-black/10 bg-surface p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-display font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-brand-black" aria-hidden="true" />
                      Vehicle Details
                    </p>
                    {vehicle.number && (
                      <span className="font-display font-extrabold text-xs tracking-wider uppercase px-2.5 py-1 rounded-lg bg-brand-yellow text-brand-black tabular-nums">
                        {vehicle.number}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3.5">
                    {vehicle.image && (
                      <div className="w-20 h-14 rounded-xl bg-[#FAF6EE] border border-black/8 overflow-hidden shrink-0">
                        <img
                          src={vehicle.image}
                          alt={vehicle.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-base text-brand-black leading-snug">
                        {vehicle.label}
                      </p>
                      <p className="text-xs text-muted mt-0.5">
                        Capacity: <span className="font-semibold text-brand-black">{vehicle.capacity}</span>
                      </p>
                      {!vehicle.number && (
                        <p className="text-[11px] text-success font-medium mt-1">
                          Verified commercial load vehicle
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Customer Reviews */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-display font-bold uppercase tracking-wider text-muted">
                    Recent Customer Feedback
                  </h3>
                  {ratingCount > 0 && (
                    <span className="text-[11px] text-muted tabular-nums">
                      Showing {reviews.length} of {ratingCount}
                    </span>
                  )}
                </div>

                {reviews.length > 0 ? (
                  <ul className="space-y-2">
                    {reviews.map((rev) => (
                      <li
                        key={rev.id}
                        className="rounded-xl bg-surface-alt/75 border border-black/6 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="inline-flex items-center gap-0.5"
                            aria-label={`${rev.rating} out of 5 stars`}
                          >
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= Number(rev.rating)
                                    ? "fill-brand-yellow text-brand-yellow"
                                    : "text-black/20"
                                }`}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-muted tabular-nums">
                            {formatReviewDate(rev.created_at)}
                          </span>
                        </div>
                        {rev.comment ? (
                          <p className="text-xs text-brand-black leading-relaxed">
                            &ldquo;{rev.comment}&rdquo;
                          </p>
                        ) : (
                          <p className="text-xs text-muted">
                            Rated {rev.rating}/5 for cargo delivery.
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-xl bg-surface-alt/70 border border-black/6 px-3.5 py-3 text-xs text-muted leading-relaxed">
                    {isVerified
                      ? "This driver has passed MiniLoad KYC & vehicle document verification. Customer reviews will appear here after rated deliveries."
                      : "Reviews from completed trips will appear here."}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky Contact Footer */}
        <div className="px-5 py-4 bg-surface border-t border-black/8 shrink-0 space-y-2.5">
          {displayPhone ? (
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Driver contact number</span>
              <span className="font-display font-bold text-brand-black tabular-nums">
                {displayPhone}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-muted">Driver contact</span>
              <span className="font-display font-semibold text-brand-black text-right">
                {profile?.maskedPhone || initialDriver?.masked_phone || "Masked until Pickup OTP"}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {telHref ? (
              <a
                href={telHref}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
              >
                <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Call Driver</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-surface-alt text-brand-black font-display font-bold text-xs transition"
              >
                <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Use Protected In-App Chat (Unlocks after Pickup OTP)</span>
              </button>
            )}

            {displayPhone && (
              <button
                type="button"
                onClick={handleCopyPhone}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-3.5 rounded-xl border border-black/10 bg-white hover:bg-surface-alt text-brand-black font-semibold text-xs transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
              >
                {copiedPhone ? (
                  <>
                    <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                    <span className="text-success">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
