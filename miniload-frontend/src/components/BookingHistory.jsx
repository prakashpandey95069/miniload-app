import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  LifeBuoy,
  Loader2,
  Navigation,
  Package,
  RefreshCw,
  Star,
  Truck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { cancelBooking, getMyBookings } from "../services/bookingService";
import {
  getRatingForBooking,
  submitRating,
} from "../services/ratingService";
import { createTicket } from "../services/ticketService";
import DriverProfileModal from "./DriverProfileModal";
import GstInvoiceModal from "./GstInvoiceModal";

const VEHICLE_LABELS = {
  e_rickshaw: "E-Rickshaw Loader",
  tata_ace: "Tata Ace",
  pickup_8ft: "Pickup 8ft Truck",
};

const STATUS_META = {
  pending: {
    label: "Searching driver",
    colorClass: "text-muted",
    icon: Clock,
  },
  accepted: {
    label: "Driver assigned",
    colorClass: "text-brand-black",
    icon: Truck,
  },
  picked_up: {
    label: "In transit",
    colorClass: "text-brand-black",
    icon: Navigation,
  },
  delivered: {
    label: "Delivered",
    colorClass: "text-success",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    colorClass: "text-danger",
    icon: XCircle,
  },
};

const RATING_LABELS = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "delivered", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

const formatBookingDate = (value) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatCurrency = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN")}`;
};

export default function BookingHistory({ onBookingsLoaded }) {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  // Ratings state
  const [ratingsByBooking, setRatingsByBooking] = useState({});
  const [ratingFormBookingId, setRatingFormBookingId] = useState(null);
  const [draftRating, setDraftRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [draftComment, setDraftComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState("");

  // Cancellation state (inline confirmation — no window.confirm)
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelError, setCancelError] = useState("");

  // Driver profile modal state
  const [driverProfileBookingId, setDriverProfileBookingId] = useState(null);

  // GST Invoice & Support Ticket state
  const [invoiceBooking, setInvoiceBooking] = useState(null);
  const [ticketBookingId, setTicketBookingId] = useState(null);
  const [ticketCategory, setTicketCategory] = useState("damage_claim");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDescription, setTicketDescription] = useState("");
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState({ type: "", text: "" });

  const handleSubmitTicket = async (e, bookingId) => {
    e.preventDefault();
    setTicketFeedback({ type: "", text: "" });
    setTicketSubmitting(true);
    try {
      const res = await createTicket({
        bookingId,
        category: ticketCategory,
        subject: ticketSubject,
        description: ticketDescription,
      });
      setTicketFeedback({ type: "success", text: res.message || "Ticket submitted." });
      setTicketSubject("");
      setTicketDescription("");
    } catch (err) {
      setTicketFeedback({ type: "error", text: err.message });
    } finally {
      setTicketSubmitting(false);
    }
  };

  const loadExistingRatings = useCallback(async (bookingList) => {
    const delivered = bookingList.filter((b) => b.status === "delivered");
    if (delivered.length === 0) return;

    const results = await Promise.allSettled(
      delivered.map(async (b) => {
        const res = await getRatingForBooking(b.id);
        return { bookingId: b.id, rating: res?.rating || null };
      })
    );

    const nextMap = {};
    for (const outcome of results) {
      if (outcome.status === "fulfilled" && outcome.value.rating) {
        nextMap[outcome.value.bookingId] = outcome.value.rating;
      }
    }

    setRatingsByBooking((prev) => ({ ...prev, ...nextMap }));
  }, []);

  const fetchBookings = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const data = await getMyBookings();
        const list = Array.isArray(data?.bookings) ? data.bookings : [];
        setBookings(list);
        if (typeof onBookingsLoaded === "function") {
          onBookingsLoaded(list);
        }
        loadExistingRatings(list);
      } catch (err) {
        setError(err.message || "Unable to load your booking history.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onBookingsLoaded, loadExistingRatings]
  );

  useEffect(() => {
    fetchBookings(false);
  }, [fetchBookings]);

  const openRatingForm = (bookingId) => {
    if (ratingFormBookingId === bookingId) {
      closeRatingForm();
      return;
    }
    setRatingFormBookingId(bookingId);
    setDraftRating(0);
    setHoverRating(0);
    setDraftComment("");
    setRatingError("");
  };

  const closeRatingForm = () => {
    setRatingFormBookingId(null);
    setDraftRating(0);
    setHoverRating(0);
    setDraftComment("");
    setRatingError("");
  };

  const handleRatingSubmit = async (e, bookingId) => {
    e.preventDefault();
    setRatingError("");

    if (!draftRating || draftRating < 1 || draftRating > 5) {
      setRatingError("Please select a rating from 1 to 5 stars.");
      return;
    }

    setRatingSubmitting(true);
    try {
      const res = await submitRating(
        bookingId,
        draftRating,
        draftComment.trim()
      );
      const savedRating = res?.rating || {
        booking_id: bookingId,
        rating: draftRating,
        comment: draftComment.trim() || null,
      };
      setRatingsByBooking((prev) => ({
        ...prev,
        [bookingId]: savedRating,
      }));
      closeRatingForm();
    } catch (err) {
      setRatingError(err.message || "Could not submit your rating. Please try again.");
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    setCancellingId(bookingId);
    setCancelError("");
    try {
      const res = await cancelBooking(bookingId);
      const updatedBooking = res?.booking;
      setBookings((prev) => {
        const nextList = prev.map((b) =>
          b.id === bookingId
            ? { ...b, ...(updatedBooking || {}), status: "cancelled" }
            : b
        );
        if (typeof onBookingsLoaded === "function") {
          onBookingsLoaded(nextList);
        }
        return nextList;
      });
      setConfirmCancelId(null);
    } catch (err) {
      setCancelError(err.message || "Unable to cancel this booking right now.");
    } finally {
      setCancellingId(null);
    }
  };

  const counts = useMemo(() => {
    const delivered = bookings.filter((b) => b.status === "delivered").length;
    const cancelled = bookings.filter((b) => b.status === "cancelled").length;
    return {
      all: bookings.length,
      active: bookings.length - delivered - cancelled,
      delivered,
      cancelled,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    if (activeFilter === "active") {
      return bookings.filter(
        (b) => b.status !== "delivered" && b.status !== "cancelled"
      );
    }
    if (activeFilter === "delivered") {
      return bookings.filter((b) => b.status === "delivered");
    }
    if (activeFilter === "cancelled") {
      return bookings.filter((b) => b.status === "cancelled");
    }
    return bookings;
  }, [bookings, activeFilter]);

  return (
    <section
      aria-labelledby="booking-history-heading"
      className="bg-white rounded-3xl border border-black/8 overflow-hidden"
    >
      {/* Header & Controls */}
      <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-black/8 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="booking-history-heading"
              className="font-display font-extrabold text-lg sm:text-xl text-brand-black tracking-tight"
            >
              Booking History
            </h2>
            <p className="text-xs sm:text-sm text-muted mt-0.5 tabular-nums">
              {loading
                ? "Loading your trips..."
                : `${bookings.length} ${bookings.length === 1 ? "trip" : "trips"} recorded`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchBookings(true)}
            disabled={loading || refreshing}
            aria-label="Refresh booking history"
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/8 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto min-w-0">
          <div
            role="tablist"
            aria-label="Filter bookings by status"
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-surface-alt rounded-xl w-full sm:w-auto max-w-full"
          >
            {FILTERS.map((filter) => {
              const selected = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveFilter(filter.id)}
                  className={`px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap text-center tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                    selected
                      ? "bg-white text-brand-black shadow-xs"
                      : "text-muted hover:text-brand-black"
                  }`}
                >
                  {filter.label} ({counts[filter.id]})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchBookings(true)}
            disabled={loading || refreshing}
            aria-label="Refresh booking history"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/8 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="py-14 px-6 text-center">
          <Loader2 className="w-6 h-6 text-brand-black animate-spin mx-auto" />
          <p className="text-sm text-muted mt-3">Fetching your bookings...</p>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          role="alert"
          className="m-5 sm:m-6 bg-danger/8 border border-danger/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-danger text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchBookings(false)}
            className="px-4 py-2 text-xs font-semibold text-white bg-brand-black hover:opacity-90 rounded-xl whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && bookings.length === 0 && (
        <div className="py-14 px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-surface-alt flex items-center justify-center mx-auto text-brand-black">
            <Package className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display font-bold text-base text-brand-black">
            No bookings yet
          </h3>
          <p className="mt-1 text-sm text-muted max-w-sm mx-auto">
            Your past and active MiniLoad trips will appear here with dates,
            fares, and live status.
          </p>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-5 inline-flex items-center gap-2 bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold text-sm px-5 py-2.5 rounded-xl transition whitespace-nowrap"
          >
            Book a Vehicle
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {!loading && !error && bookings.length > 0 && filteredBookings.length === 0 && (
        <div className="py-12 px-6 text-center">
          <p className="text-sm font-medium text-muted">
            No {activeFilter === "active" ? "active" : activeFilter === "cancelled" ? "cancelled" : "completed"} bookings found.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="mt-3 text-xs font-semibold text-brand-black underline underline-offset-4 hover:opacity-75"
          >
            Show all bookings
          </button>
        </div>
      )}

      {/* Bookings List */}
      {!loading && !error && filteredBookings.length > 0 && (
        <ul className="divide-y divide-black/8">
          {filteredBookings.map((booking) => {
            const statusInfo = STATUS_META[booking.status] || {
              label: booking.status || "Pending",
              colorClass: "text-muted",
              icon: Clock,
            };
            const StatusIcon = statusInfo.icon;
            const vehicleName =
              VEHICLE_LABELS[booking.vehicle_type] ||
              booking.vehicle_type ||
              "MiniLoad Vehicle";
            const paymentText =
              booking.status === "cancelled"
                ? "No payment required"
                : booking.payment_status === "paid"
                ? `Paid${booking.payment_method ? ` via ${booking.payment_method.toUpperCase()}` : ""}`
                : "Payment due on delivery";

            const isCompleted = booking.status === "delivered";
            const isCancelled = booking.status === "cancelled";
            const canCancel =
              booking.status === "pending" || booking.status === "accepted";
            const isConfirmingCancel = confirmCancelId === booking.id;
            const existingRating = ratingsByBooking[booking.id];
            const isRatingOpen = ratingFormBookingId === booking.id;
            const activeStarPreview = hoverRating || draftRating;

            return (
              <li
                key={booking.id}
                className="px-5 py-5 sm:px-6 hover:bg-surface/60 transition-colors duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  {/* Left: Meta, Date, Route */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted tabular-nums">
                      <span className="font-display font-bold text-brand-black">
                        #{booking.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {formatBookingDate(booking.created_at)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicleName}</span>
                      {booking.goods_category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{booking.goods_category}</span>
                        </>
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-brand-black leading-snug">
                        {booking.pickup_address || "Pickup location"}
                      </p>
                      <p className="text-xs sm:text-sm text-muted flex items-start gap-1.5 leading-snug">
                        <ArrowRight
                          className="w-3.5 h-3.5 shrink-0 mt-0.5 text-brand-black/60"
                          aria-hidden="true"
                        />
                        <span>{booking.drop_address || "Drop-off location"}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${statusInfo.colorClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {statusInfo.label}
                      </span>
                      <span className="text-black/20" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-muted">{paymentText}</span>

                      {existingRating && (
                        <>
                          <span className="text-black/20" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-brand-black tabular-nums">
                            <Star
                              className="w-3.5 h-3.5 fill-brand-yellow text-brand-yellow shrink-0"
                              aria-hidden="true"
                            />
                            Rated {Number(existingRating.rating)}/5
                          </span>
                        </>
                      )}
                    </div>

                    {existingRating?.comment && (
                      <p className="text-xs text-muted italic pt-0.5">
                        &ldquo;{existingRating.comment}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Right: Price & Actions */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-black/6">
                    <div className="sm:text-right">
                      <p className="font-display font-extrabold text-lg sm:text-xl text-brand-black tabular-nums">
                        {formatCurrency(booking.estimated_fare)}
                      </p>
                      {booking.approx_weight && (
                        <p className="text-xs text-muted tabular-nums">
                          {booking.approx_weight} kg
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {canCancel && !isConfirmingCancel && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmCancelId(booking.id);
                            setCancelError("");
                          }}
                          className="px-3 py-2 text-xs font-semibold text-danger hover:bg-danger/8 transition-colors rounded-xl whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
                        >
                          Cancel
                        </button>
                      )}

                      {isCompleted && !existingRating && (
                        <button
                          type="button"
                          onClick={() => openRatingForm(booking.id)}
                          aria-expanded={isRatingOpen}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                            isRatingOpen
                              ? "bg-brand-black text-white"
                              : "bg-brand-yellow hover:brightness-95 text-brand-black"
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isRatingOpen ? "Close Rating" : "Rate Driver"}</span>
                        </button>
                      )}

                      {booking.driver_id && (
                        <button
                          type="button"
                          onClick={() => setDriverProfileBookingId(booking.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-black border border-black/10 bg-white hover:bg-surface-alt transition-colors rounded-xl whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                          <span>Driver Profile</span>
                        </button>
                      )}

                      {isCompleted && (
                        <button
                          type="button"
                          onClick={() => setInvoiceBooking(booking)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-black border border-black/12 bg-white hover:bg-surface-alt transition-colors rounded-xl whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>GST Invoice</span>
                        </button>
                      )}

                      {(isCompleted || isCancelled) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (ticketBookingId === booking.id) {
                              setTicketBookingId(null);
                            } else {
                              setTicketBookingId(booking.id);
                              setTicketFeedback({ type: "", text: "" });
                              setTicketCategory(isCompleted ? "damage_claim" : "payment_issue");
                              setTicketSubject(`Issue with Booking #${booking.id}`);
                              setTicketDescription("");
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-muted hover:text-brand-black border border-black/10 rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          <LifeBuoy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Help</span>
                        </button>
                      )}

                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => navigate(`/tracking/${booking.id}`)}
                          className="px-3.5 py-2 text-xs font-semibold text-brand-black bg-surface-alt hover:bg-black/10 transition-colors rounded-xl whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
                        >
                          {isCompleted ? "View Receipt" : "Track Ride"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline Support / Damage Claim Ticket Form */}
                {ticketBookingId === booking.id && (
                  <form
                    onSubmit={(e) => handleSubmitTicket(e, booking.id)}
                    className="mt-4 pt-4 border-t border-black/8 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-display font-bold text-xs text-brand-black">
                        Report an issue or damage claim — Booking #{booking.id}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTicketBookingId(null)}
                        className="text-xs text-muted hover:text-brand-black"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={ticketCategory}
                        onChange={(e) => setTicketCategory(e.target.value)}
                        className="bg-surface-alt rounded-xl px-3 py-2.5 text-xs font-medium text-brand-black outline-none focus:ring-2 focus:ring-brand-yellow"
                      >
                        <option value="damage_claim">Damage claim</option>
                        <option value="payment_issue">Payment / refund issue</option>
                        <option value="driver_issue">Driver / service issue</option>
                        <option value="general">General inquiry</option>
                      </select>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        placeholder="Short subject"
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        className="sm:col-span-2 bg-surface-alt rounded-xl px-3 py-2.5 text-xs text-brand-black outline-none focus:ring-2 focus:ring-brand-yellow"
                      />
                    </div>
                    <textarea
                      rows={2}
                      required
                      maxLength={1500}
                      placeholder="Describe the issue clearly (at least 10 characters)..."
                      value={ticketDescription}
                      onChange={(e) => setTicketDescription(e.target.value)}
                      className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs text-brand-black outline-none focus:ring-2 focus:ring-brand-yellow resize-none"
                    />
                    {ticketFeedback.text && (
                      <p
                        className={`text-xs font-medium ${
                          ticketFeedback.type === "error" ? "text-danger" : "text-success"
                        }`}
                      >
                        {ticketFeedback.text}
                      </p>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={ticketSubmitting}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-black text-white text-xs font-display font-bold disabled:opacity-50"
                      >
                        {ticketSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{ticketSubmitting ? "Submitting..." : "Submit Ticket"}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Cancel Confirmation */}
                {canCancel && isConfirmingCancel && (
                  <div className="mt-4 pt-3.5 border-t border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-brand-black">
                        Cancel booking #{booking.id}?
                      </p>
                      <p className="text-xs text-muted leading-relaxed">
                        {booking.status === "accepted"
                          ? "A driver is already assigned. Cancelling now incurs a ₹50 late-cancellation fee and voids MiniLoad live GPS tracking, SOS safety, and OTP handover protection."
                          : "This releases your request immediately and cannot be undone."}
                      </p>
                      {cancelError && (
                        <p
                          role="alert"
                          className="text-xs font-medium text-danger flex items-center gap-1"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{cancelError}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmCancelId(null);
                          setCancelError("");
                        }}
                        disabled={cancellingId === booking.id}
                        className="px-3.5 py-2 text-xs font-semibold text-muted hover:text-brand-black rounded-xl transition-colors whitespace-nowrap"
                      >
                        Keep Ride
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(booking.id)}
                        disabled={cancellingId === booking.id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-danger hover:opacity-90 disabled:opacity-50 rounded-xl transition whitespace-nowrap"
                      >
                        {cancellingId === booking.id && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        )}
                        <span>
                          {cancellingId === booking.id ? "Cancelling..." : "Confirm Cancel"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Rate Your Driver Form */}
                {isCompleted && !existingRating && isRatingOpen && (
                  <form
                    onSubmit={(e) => handleRatingSubmit(e, booking.id)}
                    aria-label={`Rate your driver for booking #${booking.id}`}
                    className="mt-4 pt-4 border-t border-black/8 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-sm text-brand-black">
                          Rate Your Driver
                        </p>
                        <p className="text-xs text-muted mt-0.5">
                          How was the pickup, handling, and delivery for trip #{booking.id}?
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div
                          role="radiogroup"
                          aria-label="Driver star rating"
                          className="inline-flex items-center gap-1"
                          onMouseLeave={() => setHoverRating(0)}
                        >
                          {[1, 2, 3, 4, 5].map((starValue) => {
                            const filled = starValue <= activeStarPreview;
                            const isChecked = draftRating === starValue;
                            return (
                              <button
                                key={starValue}
                                type="button"
                                role="radio"
                                aria-checked={isChecked}
                                aria-label={`${starValue} ${starValue === 1 ? "star" : "stars"} — ${RATING_LABELS[starValue]}`}
                                onClick={() => {
                                  setDraftRating(starValue);
                                  setRatingError("");
                                }}
                                onMouseEnter={() => setHoverRating(starValue)}
                                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-alt transition-colors focus-visible:outline-2 focus-visible:outline-brand-yellow"
                              >
                                <Star
                                  className={`w-5 h-5 transition-colors ${
                                    filled
                                      ? "fill-brand-yellow text-brand-yellow"
                                      : "text-black/25"
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>

                        {activeStarPreview > 0 && (
                          <span className="text-xs font-semibold text-brand-black tabular-nums min-w-[72px]">
                            {activeStarPreview}/5 · {RATING_LABELS[activeStarPreview]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`rating-comment-${booking.id}`}
                        className="sr-only"
                      >
                        Feedback comment (optional)
                      </label>
                      <textarea
                        id={`rating-comment-${booking.id}`}
                        rows={2}
                        maxLength={300}
                        value={draftComment}
                        onChange={(e) => setDraftComment(e.target.value)}
                        placeholder="Add an optional note about punctuality, care with goods, or driver behavior..."
                        className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black placeholder:text-muted/75 outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition resize-none"
                      />
                    </div>

                    {ratingError && (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 text-xs font-medium text-danger"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{ratingError}</span>
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-muted tabular-nums">
                        {draftComment.length}/300
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={closeRatingForm}
                          disabled={ratingSubmitting}
                          className="px-4 py-2 text-xs font-semibold text-muted hover:text-brand-black transition-colors rounded-xl whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={ratingSubmitting}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold text-white bg-brand-black hover:opacity-90 disabled:opacity-50 rounded-xl transition whitespace-nowrap"
                        >
                          {ratingSubmitting && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>
                            {ratingSubmitting ? "Submitting..." : "Submit Rating"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <DriverProfileModal
        bookingId={driverProfileBookingId}
        isOpen={Boolean(driverProfileBookingId)}
        onClose={() => setDriverProfileBookingId(null)}
      />

      <GstInvoiceModal
        booking={invoiceBooking}
        onClose={() => setInvoiceBooking(null)}
      />
    </section>
  );
}
