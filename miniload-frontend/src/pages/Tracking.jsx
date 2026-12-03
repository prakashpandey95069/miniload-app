import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useLocation,
  useParams,
  useNavigate,
} from "react-router-dom";

import {
  Phone,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Navigation,
  KeyRound,
  CreditCard,
  ShieldCheck,
  AlertCircle,
  ChevronRight,
  Share2,
  ShieldAlert,
  Copy,
  Check,
  CalendarClock,
  X,
  Link2Off,
  RefreshCw,
  BellRing,
  Lock,
} from "lucide-react";

import { connectSocket } from "../services/socket";
import { useAuth } from "../context/AuthContext";
import {
  getBookingById,
  createBookingShareLink,
  revokeBookingShareLink,
  triggerBookingSos,
} from "../services/bookingService";
import {
  getPaymentConfig,
  createRazorpayOrder,
  verifyRazorpayPayment,
  submitUpiReference,
  loadRazorpayCheckoutScript,
} from "../services/paymentService";

import PushOptInBanner from "../components/PushOptInBanner";
import DriverProfileModal from "../components/DriverProfileModal";
import TripChatPanel from "../components/TripChatPanel";
import DriverRouteOptimizer from "../components/DriverRouteOptimizer";

// --------------------------------------------------
// STATUS
// --------------------------------------------------

const STATUS_LABEL = {
  pending: "Finding your driver",
  accepted: "Driver on the way",
  picked_up: "Goods picked up",
  delivered: "Delivered",
  cancelled: "Booking cancelled",
};

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const normalizePoint = (lat, lng) => {
  if (
    lat === null ||
    lat === undefined ||
    lat === "" ||
    lng === null ||
    lng === undefined ||
    lng === ""
  ) {
    return null;
  }

  const latitude = Number(lat);
  const longitude = Number(lng);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    lat: latitude,
    lng: longitude,
  };
};

// --------------------------------------------------
// TRACKING
// --------------------------------------------------

export default function Tracking() {
  const { bookingId } = useParams();

  const location = useLocation();
  const navigate = useNavigate();

  const initialBooking =
    location.state?.booking || null;

  // --------------------------------------------------
  // ALL STATE
  // IMPORTANT: hooks stay unconditional
  // --------------------------------------------------

  const [booking, setBooking] = useState(
    initialBooking
  );

  const [driver, setDriver] = useState(
    initialBooking?.driver || null
  );

  const [status, setStatus] = useState(
    initialBooking?.status || "pending"
  );

  const [loading, setLoading] = useState(
    !initialBooking
  );

  const [error, setError] = useState("");

  // Payment verification state
  const [paymentConfig, setPaymentConfig] =
    useState({ razorpayEnabled: false, keyId: null, upiId: null, upiName: "MiniLoad" });
  const [payingOnline, setPayingOnline] = useState(false);
  const [showUpiForm, setShowUpiForm] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentNotice, setPaymentNotice] = useState("");
  const [showDriverProfile, setShowDriverProfile] = useState(false);

  // Live Share Link & SOS Safety state
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareToken, setShareToken] = useState(initialBooking?.share_token || "");
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState("");

  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosNote, setSosNote] = useState("");
  const [sosSending, setSosSending] = useState(false);
  const [sosSent, setSosSent] = useState(Boolean(initialBooking?.sos_active));
  const [sosError, setSosError] = useState("");

  // Live refresh & instant status alert state
  const { user } = useAuth();
  const isAdminViewer = user?.role === "admin";
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [liveAlert, setLiveAlert] = useState(null);
  const prevStatusRef = useRef(initialBooking?.status || null);

  const announceStatusTransition = useCallback((nextStatus, driverName) => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = nextStatus;

    if (!prev || prev === nextStatus) return;

    if (nextStatus === "accepted") {
      setLiveAlert({
        tone: "success",
        title: "Driver Accepted Your Ride!",
        message: `${driverName || "A verified MiniLoad driver"} has accepted your booking and is heading to pickup. Keep your Pickup OTP ready.`,
      });
    } else if (nextStatus === "picked_up") {
      setLiveAlert({
        tone: "info",
        title: "Cargo Picked Up & In Transit",
        message: "Pickup OTP verified. Live route tracking and direct driver calling are now active.",
      });
    } else if (nextStatus === "delivered") {
      setLiveAlert({
        tone: "success",
        title: "Shipment Delivered!",
        message: "Your goods have been delivered safely.",
      });
    } else if (nextStatus === "cancelled") {
      setLiveAlert({
        tone: "danger",
        title: "Booking Cancelled",
        message: "This booking has been cancelled.",
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    getPaymentConfig()
      .then((cfg) => {
        if (active && cfg) setPaymentConfig(cfg);
      })
      .catch(() => {
        // Non-blocking: falls back to Pay on Delivery / UPI UTR
      });
    return () => {
      active = false;
    };
  }, []);

  // --------------------------------------------------
  // FETCH / REFRESH BOOKING
  // --------------------------------------------------

  const fetchBookingData = useCallback(
    async ({ isManual = false, silent = false } = {}) => {
      if (!bookingId) {
        setLoading(false);
        setError("Booking ID is missing.");
        return;
      }

      if (isManual) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      if (!silent) {
        setError("");
      }

      try {
        const data = await getBookingById(bookingId);
        const fetchedBooking = data?.booking;

        if (!fetchedBooking) {
          throw new Error("Booking data not found.");
        }

        const nextStatus = fetchedBooking.status || "pending";
        const previousStatus = prevStatusRef.current;

        setBooking(fetchedBooking);
        setStatus(nextStatus);
        setLastSyncedAt(new Date());

        if (fetchedBooking.share_token) {
          setShareToken(fetchedBooking.share_token);
        }
        if (fetchedBooking.sos_active) {
          setSosSent(true);
        }

        if (fetchedBooking.driver) {
          setDriver((prev) => ({
            ...(prev || {}),
            ...fetchedBooking.driver,
            latitude:
              fetchedBooking.driver.latitude ?? prev?.latitude ?? null,
            longitude:
              fetchedBooking.driver.longitude ?? prev?.longitude ?? null,
          }));
        }

        announceStatusTransition(nextStatus, fetchedBooking.driver?.name);

        if (isManual && previousStatus === nextStatus) {
          if (nextStatus === "pending") {
            setLiveAlert({
              tone: "info",
              title: "Status Synced",
              message: "Still matching with nearby verified drivers. You'll be notified the moment one accepts.",
            });
          } else {
            setLiveAlert({
              tone: "info",
              title: "Live Status Refreshed",
              message: `Latest trip status (${nextStatus.replace("_", " ")}) and driver coordinates are up to date.`,
            });
          }
        }
      } catch (err) {
        console.error("Tracking booking error:", err);
        if (!silent) {
          setError(err.message || "Failed to load booking.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [bookingId, announceStatusTransition]
  );

  useEffect(() => {
    fetchBookingData({ isManual: false, silent: false });
  }, [fetchBookingData]);

  // Automatic background fallback sync every 6s while waiting for a driver
  useEffect(() => {
    if (status !== "pending" || !bookingId) return undefined;
    const intervalId = setInterval(() => {
      fetchBookingData({ isManual: false, silent: true });
    }, 6000);
    return () => clearInterval(intervalId);
  }, [status, bookingId, fetchBookingData]);

  // --------------------------------------------------
  // SOCKET
  // --------------------------------------------------

  useEffect(() => {
    const socket = connectSocket();

    if (!socket) {
      console.error(
        "Socket connection unavailable"
      );
      return undefined;
    }

    const handleAccepted = (data) => {
      if (
        String(data?.id) !==
        String(bookingId)
      ) {
        return;
      }

      setBooking((prev) => ({
        ...(prev || {}),
        ...data,
      }));

      const nextStatus = data.status || "accepted";
      setStatus(nextStatus);
      setLastSyncedAt(new Date());

      if (data.driver) {
        setDriver(data.driver);
      }

      announceStatusTransition(nextStatus, data.driver?.name);
    };

    const handleStatusUpdate = (data) => {
      if (
        String(data?.id) !==
        String(bookingId)
      ) {
        return;
      }

      setBooking((prev) => ({
        ...(prev || {}),
        ...data,
      }));

      const nextStatus = data.status || "pending";
      setStatus(nextStatus);
      setLastSyncedAt(new Date());

      if (data.driver) {
        setDriver((prev) => ({
          ...(prev || {}),
          ...data.driver,
        }));
      }

      announceStatusTransition(nextStatus, data.driver?.name);
    };

    const handleDriverLocation = (
      data
    ) => {
      if (
        String(data?.bookingId) !==
        String(bookingId)
      ) {
        return;
      }

      const latitude =
        Number(data.latitude);

      const longitude =
        Number(data.longitude);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        return;
      }

      setLastSyncedAt(new Date());
      setDriver((prev) => ({
        ...(prev || {}),
        id:
          data.driverId ??
          prev?.id,
        latitude,
        longitude,
      }));
    };

    const handlePaymentCompleted = (
      data
    ) => {
      if (
        String(data?.bookingId) !==
        String(bookingId)
      ) {
        return;
      }

      setBooking((prev) => ({
        ...(prev || {}),
        payment_status: "paid",
        payment_method:
          data.paymentMethod ??
          prev?.payment_method,
        payment_transaction_id:
          data.transactionId ??
          prev?.payment_transaction_id,
        paid_at:
          data.paidAt ??
          prev?.paid_at,
      }));
      setLastSyncedAt(new Date());
    };

    socket.on(
      "booking-accepted",
      handleAccepted
    );

    socket.on(
      "booking-status-updated",
      handleStatusUpdate
    );

    socket.on(
      "driver-location-updated",
      handleDriverLocation
    );

    socket.on(
      "payment-completed",
      handlePaymentCompleted
    );

    return () => {
      socket.off(
        "booking-accepted",
        handleAccepted
      );

      socket.off(
        "booking-status-updated",
        handleStatusUpdate
      );

      socket.off(
        "driver-location-updated",
        handleDriverLocation
      );

      socket.off(
        "payment-completed",
        handlePaymentCompleted
      );
    };
  }, [bookingId, announceStatusTransition]);

  // --------------------------------------------------
  // COORDINATES
  // --------------------------------------------------

  const pickup = useMemo(() => {
    if (!booking) return null;

    return normalizePoint(
      booking.pickup_lat ??
        booking.pickup_latitude,
      booking.pickup_lng ??
        booking.pickup_longitude
    );
  }, [booking]);

  const drop = useMemo(() => {
    if (!booking) return null;

    return normalizePoint(
      booking.drop_lat ??
        booking.drop_latitude,
      booking.drop_lng ??
        booking.drop_longitude
    );
  }, [booking]);

  const liveDriver = useMemo(() => {
    return normalizePoint(
      driver?.latitude,
      driver?.longitude
    );
  }, [
    driver?.latitude,
    driver?.longitude,
  ]);

  const bookingStops = useMemo(() => {
    const raw = booking?.stops;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }, [booking?.stops]);

  const shareUrl = useMemo(() => {
    if (!shareToken || typeof window === "undefined") return "";
    return `${window.location.origin}/track/shared/${shareToken}`;
  }, [shareToken]);

  const handleOpenShareModal = async () => {
    setShareModalOpen(true);
    setShareError("");
    setShareCopied(false);
    if (!shareToken) {
      setShareLoading(true);
      try {
        const res = await createBookingShareLink(booking?.id || bookingId, false);
        setShareToken(res.shareToken || "");
      } catch (err) {
        setShareError(err.message || "Could not generate share link.");
      } finally {
        setShareLoading(false);
      }
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareError("Copy failed. Please copy the link manually.");
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: `MiniLoad Live Trip #${booking?.id || bookingId}`,
        text: `Track this MiniLoad cargo delivery live:`,
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleRevokeShareLink = async () => {
    setShareLoading(true);
    setShareError("");
    try {
      await revokeBookingShareLink(booking?.id || bookingId);
      setShareToken("");
      setShareModalOpen(false);
    } catch (err) {
      setShareError(err.message || "Failed to revoke share link.");
    } finally {
      setShareLoading(false);
    }
  };

  const handleConfirmSos = async () => {
    if (sosSending) return;
    setSosSending(true);
    setSosError("");

    let lat = null;
    let lng = null;

    if (navigator.geolocation) {
      await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
            resolve();
          },
          () => resolve(),
          { enableHighAccuracy: true, timeout: 3500, maximumAge: 10000 }
        );
      });
    }

    try {
      await triggerBookingSos(booking?.id || bookingId, {
        latitude: lat,
        longitude: lng,
        note: sosNote.trim() || "Emergency SOS triggered from live tracking screen",
      });
      setSosSent(true);
      setSosModalOpen(false);
      setSosNote("");
    } catch (err) {
      setSosError(err.message || "Could not send SOS alert. Please dial 112 immediately.");
    } finally {
      setSosSending(false);
    }
  };

  // --------------------------------------------------
  // DERIVED VALUES
  // --------------------------------------------------

  const statusLabel =
    STATUS_LABEL[status] ||
    "Booking in progress";

  const handlePayOnline = async () => {
    if (!booking?.id || payingOnline) return;
    setPaymentError("");
    setPaymentNotice("");
    setPayingOnline(true);

    try {
      const order = await createRazorpayOrder(booking.id);
      const sdkReady = await loadRazorpayCheckoutScript();
      if (!sdkReady || typeof window.Razorpay !== "function") {
        throw new Error(
          "Could not load Razorpay checkout. Please check your connection or pay via UPI/Cash."
        );
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: paymentConfig.upiName || "MiniLoad",
        description: `MiniLoad Booking #${booking.id}`,
        order_id: order.orderId,
        theme: { color: "#15140F" },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment({
              bookingId: booking.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verified?.booking) {
              setBooking((prev) => ({ ...(prev || {}), ...verified.booking }));
            }
            setPaymentNotice("Online payment verified and recorded.");
          } catch (verifyErr) {
            setPaymentError(
              verifyErr.message || "Payment verification failed."
            );
          } finally {
            setPayingOnline(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPayingOnline(false);
          },
        },
      });

      rzp.on("payment.failed", (resp) => {
        setPaymentError(
          resp?.error?.description || "Payment was declined. Please try again."
        );
        setPayingOnline(false);
      });

      rzp.open();
    } catch (err) {
      setPaymentError(err.message || "Unable to initiate online payment.");
      setPayingOnline(false);
    }
  };

  const handleSubmitUtr = async (e) => {
    e.preventDefault();
    if (!booking?.id || utrSubmitting) return;
    setPaymentError("");
    setPaymentNotice("");

    const cleanUtr = utrInput.trim();
    if (!/^[A-Za-z0-9]{10,24}$/.test(cleanUtr)) {
      setPaymentError(
        "Enter a valid 10-24 character UPI Transaction / UTR ID."
      );
      return;
    }

    setUtrSubmitting(true);
    try {
      const res = await submitUpiReference(booking.id, cleanUtr);
      if (res?.booking) {
        setBooking((prev) => ({ ...(prev || {}), ...res.booking }));
      }
      setUtrInput("");
      setShowUpiForm(false);
      setPaymentNotice(
        "UPI reference shared with your driver for instant verification."
      );
    } catch (err) {
      setPaymentError(err.message || "Failed to submit UPI reference.");
    } finally {
      setUtrSubmitting(false);
    }
  };

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-yellow" />
      </div>
    );
  }

  // --------------------------------------------------
  // ERROR
  // --------------------------------------------------

  if (error && !booking) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center">
        <p className="text-danger font-semibold mb-4">
          {error}
        </p>

        <button
          onClick={() =>
            navigate("/")
          }
          className="bg-brand-black text-white px-5 py-3 rounded-xl"
        >
          Back to Home
        </button>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6 text-center">
        <p className="text-muted">
          Booking not found.
        </p>
      </div>
    );
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="min-h-screen bg-surface font-body">

      {/* HEADER */}
      <div className="bg-white px-4 py-3 flex items-center justify-between gap-2 border-b border-surface-alt relative z-10">
        <button
          type="button"
          onClick={() =>
            navigate(isAdminViewer ? "/dashboard/admin" : "/dashboard/user")
          }
          className="flex items-center gap-1.5 text-sm font-semibold text-brand-black shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isAdminViewer ? "Admin Panel" : "My Bookings"}</span>
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-semibold text-brand-black tabular-nums">
              Booking #{bookingId}
            </p>
            {lastSyncedAt && (
              <p className="text-[10px] text-muted tabular-nums">
                Synced{" "}
                {lastSyncedAt.toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => fetchBookingData({ isManual: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-yellow text-[#15140F] font-display font-bold text-xs hover:brightness-95 transition disabled:opacity-60 shrink-0"
            title="Fetch latest driver acceptance & live GPS status"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>{refreshing ? "Syncing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto p-4 space-y-4">

        {/* INSTANT STATUS / DRIVER ACCEPTED NOTIFICATION BANNER */}
        {liveAlert && (
          <div
            role="status"
            className={`rounded-2xl p-4 border flex items-start justify-between gap-3 ${
              liveAlert.tone === "success"
                ? "bg-success/10 border-success/30 text-brand-black"
                : liveAlert.tone === "danger"
                ? "bg-danger/10 border-danger/30 text-danger"
                : "bg-brand-yellow/20 border-brand-yellow/50 text-brand-black"
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <BellRing className="w-4 h-4 shrink-0 mt-0.5 text-brand-black" />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm leading-tight">
                  {liveAlert.title}
                </p>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  {liveAlert.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-muted hover:text-brand-black shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ADMIN LIVE MONITOR CONTEXT STRIP */}
        {isAdminViewer && (
          <div className="bg-brand-black text-white rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-display font-bold text-brand-yellow uppercase tracking-wider">
                Admin Live Trip Monitor · #{bookingId}
              </p>
              <span className="text-[11px] font-semibold text-white/75 capitalize">
                {String(status || "").replace("_", " ")}
              </span>
            </div>
            {booking.customer && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/85 border-t border-white/10 pt-2">
                <span>
                  Customer: <strong className="text-white">{booking.customer.name}</strong>
                </span>
                {booking.customer.phone && (
                  <a
                    href={`tel:${booking.customer.phone}`}
                    className="text-brand-yellow font-semibold tabular-nums hover:underline"
                  >
                    {booking.customer.phone}
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {!isAdminViewer && <PushOptInBanner />}

        {/* LIVE TRAFFIC-AWARE ROUTE MAP (SAME GOOGLE MAPS ENGINE AS DRIVER) */}
        {status !== "pending" && status !== "cancelled" && (
          <DriverRouteOptimizer
            trip={{ ...booking, status }}
            driverLocation={liveDriver}
            viewerRole={isAdminViewer ? "admin" : "customer"}
          />
        )}

        {/* PENDING */}
        {status === "pending" && (
          <div className="bg-white rounded-3xl p-8 sm:p-10 text-center shadow-sm space-y-4 mt-4">

            <Loader2
              className="w-14 h-14 text-brand-yellow animate-spin mx-auto"
              strokeWidth={3}
            />

            <h3 className="font-display font-bold text-brand-black text-lg">
              Finding your driver
            </h3>

            <p className="text-sm text-muted max-w-xs mx-auto">
              Matching your goods with the nearest verified vehicle. This screen updates automatically as soon as a driver accepts.
            </p>

            <div className="flex items-center justify-center gap-2 text-xs text-muted pt-1">
              <span className="w-2 h-2 rounded-full bg-brand-yellow animate-pulse" />
              Auto-syncing every few seconds...
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => fetchBookingData({ isManual: true })}
                disabled={refreshing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-brand-black text-white font-display font-bold text-xs hover:opacity-90 transition disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 text-brand-yellow ${
                    refreshing ? "animate-spin" : ""
                  }`}
                />
                {refreshing ? "Checking for driver..." : "Refresh Status Now"}
              </button>
            </div>

          </div>
        )}

        {/* CANCELLED */}
        {status === "cancelled" && (
          <div className="bg-white rounded-3xl p-8 text-center shadow-sm space-y-3 mt-6 border border-danger/20">
            <h3 className="font-display font-bold text-danger text-lg">
              Booking cancelled
            </h3>
            <p className="text-sm text-muted max-w-xs mx-auto">
              This trip has been cancelled. No payment is required.
            </p>
            <button
              type="button"
              onClick={() => navigate("/dashboard/user")}
              className="mt-2 inline-flex items-center justify-center bg-brand-black text-white font-display font-bold text-sm px-5 py-2.5 rounded-xl"
            >
              Back to Dashboard
            </button>
          </div>
        )}

        {/* STATUS */}
        {status !== "pending" && status !== "cancelled" && (
          <div className="bg-brand-black rounded-3xl p-6 text-white">

            <span className="text-success text-xs font-bold flex items-center gap-1.5 w-fit mb-5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {statusLabel}
            </span>

            <div className="relative pl-1">

              <div className="absolute left-[13px] top-6 bottom-6 w-[2px] border-l-2 border-dashed border-brand-yellow" />

              {/* PICKUP */}
              <div className="flex items-center gap-3 mb-5">

                <span className="w-6 h-6 rounded-full bg-brand-yellow flex items-center justify-center shrink-0 z-10">
                  <span className="w-2 h-2 rounded-full bg-brand-black" />
                </span>

                <div className="min-w-0">
                  <p className="text-xs text-white/50 mb-1">
                    Pickup
                  </p>

                  <p className="text-sm font-medium truncate">
                    {booking.pickup_address ||
                      "Pickup location"}
                  </p>
                </div>

              </div>

              {/* INTERMEDIATE STOPS */}
              {bookingStops.map((stop, idx) => (
                <div key={`status-stop-${idx}`} className="flex items-center gap-3 mb-5">
                  <span className="w-6 h-6 rounded-full bg-brand-yellow/20 border border-brand-yellow text-brand-yellow font-display font-bold text-[11px] flex items-center justify-center shrink-0 z-10 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-white/50 mb-0.5">
                      Stop {idx + 1}
                    </p>
                    <p className="text-sm font-medium truncate">
                      {stop.address}
                    </p>
                  </div>
                </div>
              ))}

              {/* DROP */}
              <div className="flex items-center gap-3">

                <span className="w-6 h-6 rounded-full border-2 border-white shrink-0 z-10 bg-brand-black flex items-center justify-center">
                  <span className="w-2 h-2 rounded-sm bg-white" />
                </span>

                <div className="min-w-0">
                  <p className="text-xs text-white/50 mb-1">
                    Drop
                  </p>

                  <p className="text-sm font-medium truncate">
                    {booking.drop_address ||
                      "Drop location"}
                  </p>
                </div>

              </div>

            </div>

            {booking.scheduled_at && (
              <div className="mt-4 pt-3 border-t border-white/15 flex items-center gap-2 text-xs text-brand-yellow font-semibold">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span>
                  Scheduled Pickup:{" "}
                  {new Date(booking.scheduled_at).toLocaleString("en-IN", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            )}

          </div>
        )}

        {/* SAFETY & LIVE SHARING STRIP */}
        {status !== "cancelled" && (
          <div className="bg-white rounded-3xl border border-black/8 p-4 space-y-3">
            {sosSent && (
              <div className="bg-danger/10 border border-danger/25 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-danger font-semibold">
                <span className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  SOS alert active — MiniLoad safety team notified
                </span>
                <a
                  href="tel:112"
                  className="underline font-bold whitespace-nowrap shrink-0"
                >
                  Call 112
                </a>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleOpenShareModal}
                className="min-h-[44px] bg-surface-alt hover:bg-brand-yellow/25 text-brand-black font-display font-bold text-xs px-3 py-2.5 rounded-2xl flex items-center justify-center gap-2 transition"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                {shareToken ? "Manage Share Link" : "Share Live Trip"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSosError("");
                  setSosModalOpen(true);
                }}
                className="min-h-[44px] bg-danger/10 hover:bg-danger/15 border border-danger/25 text-danger font-display font-bold text-xs px-3 py-2.5 rounded-2xl flex items-center justify-center gap-2 transition"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Emergency SOS
              </button>
            </div>
          </div>
        )}

        {/* HANDOVER OTP CARD */}
        {((status === "accepted" && booking.pickup_otp) ||
          (status === "picked_up" && booking.delivery_otp)) && (
          <div className="bg-brand-yellow rounded-3xl p-5 text-brand-black shadow-sm flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-black/80">
                <KeyRound className="w-3.5 h-3.5" />
                {status === "accepted" ? "Pickup Handover OTP" : "Delivery Handover OTP"}
              </p>
              <p className="text-xs text-brand-black/80 leading-snug max-w-xs">
                {status === "accepted"
                  ? "Share this 4-digit code with your driver only when loading begins."
                  : "Share this 4-digit code with your driver only after goods are unloaded safely."}
              </p>
            </div>
            <div className="bg-brand-black text-brand-yellow font-display font-extrabold text-2xl tracking-[0.2em] px-4 py-2.5 rounded-2xl shrink-0 tabular-nums">
              {status === "accepted" ? booking.pickup_otp : booking.delivery_otp}
            </div>
          </div>
        )}

        {/* DRIVER CARD */}
        {driver && status !== "cancelled" && (
          <div className="bg-white rounded-3xl p-5 shadow-sm space-y-4">

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowDriverProfile(true)}
                className="flex items-center gap-3 min-w-0 text-left group flex-1 rounded-2xl -m-1.5 p-1.5 hover:bg-surface-alt/70 transition focus-visible:outline-2 focus-visible:outline-brand-yellow"
              >
                <div className="w-12 h-12 bg-brand-yellow rounded-full flex items-center justify-center font-display font-bold text-brand-black text-lg shrink-0">
                  {driver.name
                    ?.charAt(0)
                    ?.toUpperCase() ||
                    "D"}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-display font-bold text-brand-black truncate group-hover:underline underline-offset-2">
                      {driver.name || "Driver"}
                    </h4>
                    <ShieldCheck
                      className="w-4 h-4 text-success shrink-0"
                      aria-label="Verified partner"
                    />
                  </div>

                  <p className="text-xs text-muted truncate">
                    {driver.phone
                      ? driver.phone
                      : driver.masked_phone
                      ? `${driver.masked_phone} · Protected until Pickup OTP`
                      : "Contact protected until Pickup OTP"}
                  </p>

                  <span className="inline-flex items-center gap-0.5 text-[11px] font-display font-bold text-brand-black mt-0.5">
                    View driver profile &amp; ratings
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </span>
                </div>
              </button>

              {driver.phone ? (
                <a
                  href={`tel:${String(driver.phone).replace(/[^+\d]/g, "")}`}
                  aria-label={`Call ${driver.name || "driver"}`}
                  title={`Call ${driver.name || "driver"}`}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-brand-yellow hover:brightness-95 text-brand-black shrink-0 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                </a>
              ) : (
                <div
                  title="Phone number unlocks automatically once Pickup OTP is verified"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-surface-alt text-muted shrink-0"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
            </div>

            {!driver.phone && status === "accepted" && (
              <div className="rounded-2xl bg-surface-alt border border-black/8 px-3.5 py-2.5 text-xs text-muted flex items-start gap-2">
                <Lock className="w-4 h-4 text-brand-black shrink-0 mt-0.5" />
                <span>
                  <strong className="text-brand-black">Anti-Bypass Trip Protection:</strong>{" "}
                  Coordinate pickup using the secure in-app chat below. Direct calling unlocks automatically after Pickup OTP verification.
                </span>
              </div>
            )}

            {/* SECURE IN-APP TRIP CHAT */}
            <TripChatPanel
              bookingId={booking.id || bookingId}
              viewerRole={user?.role || "customer"}
              contactUnlocked={Boolean(driver.contact_unlocked || driver.phone)}
              tripStatus={status}
              compact
            />

            <div className="flex items-center gap-2 text-sm">

              <Navigation className="w-4 h-4 text-success" />

              <span className="text-muted">
                Driver location:
              </span>

              <span className="font-semibold text-brand-black">
                {liveDriver
                  ? "Live"
                  : "Waiting..."}
              </span>

            </div>

            <div className="flex justify-between text-sm border-t border-surface-alt pt-3">

              <span className="text-muted">
                Vehicle
              </span>

              <span className="font-semibold text-brand-black">
                {booking.vehicle_type ||
                  "Vehicle"}
              </span>

            </div>

            <div className="flex justify-between text-sm">

              <span className="text-muted">
                Amount to pay
              </span>

              <span className="font-display font-bold text-brand-black tabular-nums">
                ₹
                {booking.estimated_fare ||
                  0}
              </span>

            </div>

            {booking.payment_status === "paid" ? (
              <div className="bg-success/10 text-success rounded-xl p-3 text-sm font-semibold text-center space-y-0.5">
                <p>
                  Payment verified &amp; completed
                  {booking.payment_method
                    ? ` via ${booking.payment_method.toUpperCase()}`
                    : ""}
                </p>
                {booking.payment_transaction_id && (
                  <p className="text-[11px] font-medium opacity-85 tabular-nums">
                    Txn ID: {booking.payment_transaction_id}
                  </p>
                )}
              </div>
            ) : !isAdminViewer ? (
              <div className="border-t border-surface-alt pt-3 space-y-3">
                {booking.payment_reference && (
                  <div className="bg-surface-alt rounded-xl p-3 text-xs flex items-center justify-between gap-2">
                    <span className="text-muted">Shared UPI UTR</span>
                    <span className="font-display font-bold text-brand-black tabular-nums">
                      {booking.payment_reference}
                    </span>
                  </div>
                )}

                {paymentError && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-danger flex items-start gap-1.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{paymentError}</span>
                  </p>
                )}

                {paymentNotice && (
                  <p className="text-xs font-medium text-success flex items-start gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{paymentNotice}</span>
                  </p>
                )}

                {paymentConfig.razorpayEnabled && (
                  <button
                    type="button"
                    onClick={handlePayOnline}
                    disabled={payingOnline}
                    className="w-full bg-brand-black text-white font-display font-bold py-3 rounded-2xl flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                  >
                    {payingOnline ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    {payingOnline
                      ? "Opening Secure Checkout..."
                      : `Pay ₹${booking.estimated_fare || 0} Online (Razorpay)`}
                  </button>
                )}

                {!showUpiForm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowUpiForm(true);
                      setPaymentError("");
                    }}
                    className="w-full border border-black/15 hover:border-brand-black text-brand-black font-semibold py-2.5 rounded-xl text-xs transition-colors"
                  >
                    {booking.payment_reference
                      ? "Update UPI Reference (UTR)"
                      : "Paid via UPI? Share UTR for Driver Verification"}
                  </button>
                ) : (
                  <form onSubmit={handleSubmitUtr} className="space-y-2 bg-surface-alt p-3 rounded-2xl">
                    <label
                      htmlFor="tracking-utr-input"
                      className="block text-xs font-semibold text-brand-black"
                    >
                      Enter 12-digit UPI UTR / Reference ID
                    </label>
                    <input
                      id="tracking-utr-input"
                      type="text"
                      maxLength={24}
                      placeholder="e.g., 432198765432"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-semibold uppercase text-brand-black outline-none border border-black/10 focus:border-brand-yellow"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowUpiForm(false)}
                        className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-brand-black"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={utrSubmitting}
                        className="px-3.5 py-1.5 text-xs font-display font-bold bg-brand-black text-white rounded-lg disabled:opacity-50"
                      >
                        {utrSubmitting ? "Saving..." : "Share with Driver"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : null}

            {driver.phone && (
              <a
                href={`tel:${driver.phone}`}
                className="w-full bg-brand-yellow text-brand-black font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 text-sm"
              >
                <Phone className="w-4 h-4" />
                Call driver
              </a>
            )}

          </div>
        )}

        {/* DELIVERED */}
        {status === "delivered" && (
          <div className="bg-success/10 rounded-2xl p-4 text-center text-success font-display font-bold flex items-center justify-center gap-2">

            <CheckCircle2 className="w-5 h-5" />

            Delivered successfully!

          </div>
        )}

      </div>

      <DriverProfileModal
        bookingId={booking?.id || bookingId}
        initialDriver={driver}
        isOpen={showDriverProfile}
        onClose={() => setShowDriverProfile(false)}
      />

      {/* LIVE SHARE LINK MODAL */}
      {shareModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share live trip tracking"
          className="fixed inset-0 z-[1300] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-[#14161D] rounded-t-3xl sm:rounded-3xl border border-black/10 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-brand-black">
                Share Live Trip Status
              </h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                aria-label="Close share dialog"
                className="w-9 h-9 rounded-xl bg-surface-alt flex items-center justify-center text-brand-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Send this read-only tracking link to your receiver, shop, or family. Your phone number, email, and handover OTPs stay private and are never shown on the shared page.
            </p>

            {shareError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {shareError}
              </p>
            )}

            {shareLoading ? (
              <div className="py-6 text-center">
                <Loader2 className="w-5 h-5 animate-spin text-brand-black mx-auto" />
              </div>
            ) : shareUrl ? (
              <div className="space-y-3">
                <div className="bg-surface-alt rounded-xl px-3.5 py-3 text-xs font-mono text-brand-black break-all select-all border border-black/8">
                  {shareUrl}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="min-h-[44px] bg-brand-yellow text-[#15140F] font-display font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                  >
                    {shareCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {shareCopied ? "Link Copied" : "Copy Link"}
                  </button>

                  {typeof navigator !== "undefined" && navigator.share ? (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="min-h-[44px] bg-brand-black text-white font-display font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4" />
                      Share via App
                    </button>
                  ) : (
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] bg-brand-black text-white font-display font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                    >
                      Open Preview
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleRevokeShareLink}
                  className="w-full py-2.5 text-xs font-semibold text-danger hover:underline flex items-center justify-center gap-1.5"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  Revoke Share Link
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* EMERGENCY SOS CONFIRMATION MODAL */}
      {sosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Emergency SOS Safety"
          className="fixed inset-0 z-[1300] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSosModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-[#14161D] rounded-t-3xl sm:rounded-3xl border border-danger/30 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-danger">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="font-display font-bold text-base">
                  Emergency SOS Safety
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSosModalOpen(false)}
                aria-label="Close SOS dialog"
                className="w-9 h-9 rounded-xl bg-surface-alt flex items-center justify-center text-brand-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Use this in an urgent road, cargo, or personal safety emergency. We will share your live GPS coordinates with the MiniLoad safety dispatch team immediately.
            </p>

            <a
              href="tel:112"
              className="w-full min-h-[44px] bg-brand-black text-white font-display font-bold text-sm rounded-2xl flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4 text-brand-yellow" />
              Dial 112 (National Emergency Helpline)
            </a>

            <div className="space-y-1.5">
              <label
                htmlFor="sos-note-input"
                className="block text-xs font-semibold text-brand-black"
              >
                Brief details (optional)
              </label>
              <input
                id="sos-note-input"
                type="text"
                maxLength={250}
                value={sosNote}
                onChange={(e) => setSosNote(e.target.value)}
                placeholder="e.g., Vehicle breakdown on highway, need immediate assistance"
                className="w-full bg-surface-alt rounded-xl px-3.5 py-2.5 text-xs font-medium text-brand-black border border-black/10 outline-none focus:border-danger"
              />
            </div>

            {sosError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {sosError}
              </p>
            )}

            <button
              type="button"
              onClick={handleConfirmSos}
              disabled={sosSending}
              className="w-full min-h-[46px] bg-danger text-white font-display font-bold text-sm rounded-2xl flex items-center justify-center gap-2 disabled:opacity-55"
            >
              {sosSending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending SOS Alert...
                </>
              ) : (
                <>
                  <ShieldAlert className="w-4 h-4" />
                  Send SOS Alert to MiniLoad Safety Team
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
