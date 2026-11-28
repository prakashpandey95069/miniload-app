import React, {
  useCallback,
  useEffect,
  useMemo,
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
  MapPin,
  Navigation,
  Route as RouteIcon,
  KeyRound,
  CreditCard,
  ShieldCheck,
  AlertCircle,
  ChevronRight,
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { connectSocket } from "../services/socket";
import { getBookingById } from "../services/bookingService";
import {
  getPaymentConfig,
  createRazorpayOrder,
  verifyRazorpayPayment,
  submitUpiReference,
  loadRazorpayCheckoutScript,
} from "../services/paymentService";

import {
  getRoute,
  formatDistance,
  formatDuration,
  getArrivalTime,
} from "../services/routeService";
import PushOptInBanner from "../components/PushOptInBanner";
import DriverProfileModal from "../components/DriverProfileModal";

// --------------------------------------------------
// LEAFLET DEFAULT ICON FIX
// --------------------------------------------------

delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",

  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",

  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

// --------------------------------------------------
// DRIVER ICON
// --------------------------------------------------

const driverIcon = L.divIcon({
  className: "",
  html: `
    <div style="
      width: 42px;
      height: 42px;
      background: #FFC900;
      border: 4px solid #15140F;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.3);
    ">
      🚚
    </div>
  `,
  iconSize: [42, 42],
  iconAnchor: [21, 21],
});

// --------------------------------------------------
// MAP CONTROLLER
// --------------------------------------------------

function MapController({ pickup, drop, driver }) {
  const map = useMap();

  useEffect(() => {
    const points = [];

    if (pickup) {
      points.push([pickup.lat, pickup.lng]);
    }

    if (drop) {
      points.push([drop.lat, drop.lng]);
    }

    if (driver) {
      points.push([driver.lat, driver.lng]);
    }

    if (!points.length) return;

    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }

    map.fitBounds(L.latLngBounds(points), {
      padding: [40, 40],
      maxZoom: 15,
    });
  }, [
    pickup?.lat,
    pickup?.lng,
    drop?.lat,
    drop?.lng,
    map,
  ]);

  return null;
}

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
  const latitude = Number(lat);
  const longitude = Number(lng);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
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

  const [route, setRoute] = useState(null);

  const [routeLoading, setRouteLoading] =
    useState(false);

  const [routeError, setRouteError] =
    useState("");

  const [lastRoutedDriver, setLastRoutedDriver] =
    useState(null);

  const [lastRouteAt, setLastRouteAt] =
    useState(null);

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
  // FETCH BOOKING
  // --------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const loadBooking = async () => {
      try {
        setLoading(true);
        setError("");

        const data =
          await getBookingById(bookingId);

        if (!mounted) return;

        const fetchedBooking =
          data?.booking;

        if (!fetchedBooking) {
          throw new Error(
            "Booking data not found."
          );
        }

        setBooking(fetchedBooking);

        setStatus(
          fetchedBooking.status ||
            "pending"
        );

        if (fetchedBooking.driver) {
          setDriver(
            fetchedBooking.driver
          );
        }
      } catch (err) {
        console.error(
          "Tracking booking error:",
          err
        );

        if (mounted) {
          setError(
            err.message ||
              "Failed to load booking."
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    if (bookingId) {
      loadBooking();
    } else {
      setLoading(false);
      setError(
        "Booking ID is missing."
      );
    }

    return () => {
      mounted = false;
    };
  }, [bookingId]);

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

      setStatus(
        data.status || "accepted"
      );

      if (data.driver) {
        setDriver(data.driver);
      }

      setRoute(null);
      setLastRoutedDriver(null);
      setRouteError("");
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

      setStatus(
        data.status ||
          "pending"
      );

      if (data.driver) {
        setDriver(data.driver);
      }

      // Status change means route phase can change.
      setRoute(null);
      setLastRoutedDriver(null);
      setRouteError("");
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
  }, [bookingId]);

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

  // --------------------------------------------------
  // ROUTE DESTINATION
  // --------------------------------------------------

  const routeDestination =
    useMemo(() => {
      if (!liveDriver) return null;

      if (status === "accepted") {
        return pickup;
      }

      if (status === "picked_up") {
        return drop;
      }

      return null;
    }, [
      status,
      liveDriver,
      pickup,
      drop,
    ]);

  // --------------------------------------------------
  // ROUTE CALCULATION
  // --------------------------------------------------

  const calculateRoute =
    useCallback(
      async (force = false) => {
        if (
          status === "pending" ||
          status === "delivered" ||
          status === "cancelled" ||
          !liveDriver ||
          !routeDestination
        ) {
          setRoute(null);
          setRouteError("");
          return;
        }

        // Avoid calling routing API for every
        // tiny GPS movement.
        if (
          !force &&
          lastRoutedDriver
        ) {
          const latDiff =
            Math.abs(
              liveDriver.lat -
                lastRoutedDriver.lat
            );

          const lngDiff =
            Math.abs(
              liveDriver.lng -
                lastRoutedDriver.lng
            );

          // Approximately 30 metres.
          if (
            latDiff < 0.00025 &&
            lngDiff < 0.00025
          ) {
            return;
          }
        }

        try {
          setRouteLoading(true);
          setRouteError("");

          const routes =
            await getRoute({
              start: liveDriver,
              end: routeDestination,
              alternatives: true,
            });

          if (
            !Array.isArray(routes) ||
            routes.length === 0
          ) {
            throw new Error(
              "No road route found."
            );
          }

          setRoute({
            routes,
            selected: routes[0],
            phase:
              status === "picked_up"
                ? "delivery"
                : "pickup",
          });

          setLastRoutedDriver({
            lat: liveDriver.lat,
            lng: liveDriver.lng,
          });

          setLastRouteAt(
            new Date()
          );
        } catch (err) {
          console.error(
            "Tracking route error:",
            err
          );

          setRouteError(
            err.message ||
              "Unable to calculate road route."
          );
        } finally {
          setRouteLoading(false);
        }
      },
      [
        status,
        liveDriver,
        routeDestination,
        lastRoutedDriver,
      ]
    );

  // --------------------------------------------------
  // AUTO ROUTE UPDATE
  // --------------------------------------------------

  useEffect(() => {
    if (
      status !== "accepted" &&
      status !== "picked_up"
    ) {
      setRoute(null);
      setLastRoutedDriver(null);
      return undefined;
    }

    if (
      !liveDriver ||
      !routeDestination
    ) {
      return undefined;
    }

    const timer = setTimeout(
      () => {
        calculateRoute();
      },
      700
    );

    return () =>
      clearTimeout(timer);
  }, [
    status,
    liveDriver,
    routeDestination,
    calculateRoute,
  ]);

  // --------------------------------------------------
  // DERIVED VALUES
  // --------------------------------------------------

  const statusLabel =
    STATUS_LABEL[status] ||
    "Booking in progress";

  const mapCenter =
    liveDriver ||
    pickup ||
    drop || {
      lat: 27.4924,
      lng: 77.6737,
    };

  const routeGeometry =
    route?.selected?.geometry || [];

  const routeDistance =
    route?.selected?.distance || 0;

  const routeDuration =
    route?.selected?.duration || 0;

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
      <div className="bg-white px-4 py-3.5 flex items-center justify-between border-b border-surface-alt relative z-10">
        <button
          onClick={() =>
            navigate("/")
          }
          className="flex items-center gap-1 text-sm font-semibold text-brand-black"
        >
          <ArrowLeft className="w-4 h-4" />
          Home
        </button>

        <span className="text-xs font-semibold text-muted">
          Booking #{bookingId}
        </span>
      </div>

      <div className="max-w-lg mx-auto p-4 space-y-4">

        <PushOptInBanner />

        {/* LIVE MAP */}
        {status !== "pending" && status !== "cancelled" && (
          <div className="bg-white rounded-3xl overflow-hidden shadow-sm">

            <div className="px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-brand-black">
                  Live tracking
                </h3>

                <p className="text-xs text-muted mt-1">
                  {liveDriver
                    ? "Driver location is updating live"
                    : "Waiting for driver's location"}
                </p>
              </div>

              <div className="flex items-center gap-1 text-success text-xs font-semibold">
                <span className="w-2 h-2 bg-success rounded-full animate-pulse" />
                LIVE
              </div>
            </div>

            <div className="h-[360px] w-full relative z-0 isolate overflow-hidden">

              {pickup ||
              drop ||
              liveDriver ? (
                <MapContainer
                  center={[
                    mapCenter.lat,
                    mapCenter.lng,
                  ]}
                  zoom={13}
                  scrollWheelZoom={true}
                  className="h-full w-full"
                >

                  <TileLayer
                    attribution="&copy; OpenStreetMap contributors"
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <MapController
                    pickup={pickup}
                    drop={drop}
                    driver={liveDriver}
                  />

                  {/* DRIVER */}
                  {liveDriver && (
                    <Marker
                      position={[
                        liveDriver.lat,
                        liveDriver.lng,
                      ]}
                      icon={driverIcon}
                    >
                      <Popup>
                        <strong>
                          {driver?.name ||
                            "Driver"}
                        </strong>
                        <br />
                        Live driver location
                      </Popup>
                    </Marker>
                  )}

                  {/* PICKUP */}
                  {pickup && (
                    <Marker
                      position={[
                        pickup.lat,
                        pickup.lng,
                      ]}
                    >
                      <Popup>
                        <strong>
                          Pickup
                        </strong>
                        <br />
                        {booking.pickup_address}
                      </Popup>
                    </Marker>
                  )}

                  {/* DROP */}
                  {drop && (
                    <Marker
                      position={[
                        drop.lat,
                        drop.lng,
                      ]}
                    >
                      <Popup>
                        <strong>
                          Destination
                        </strong>
                        <br />
                        {booking.drop_address}
                      </Popup>
                    </Marker>
                  )}

                  {/* ACTUAL ROAD ROUTE */}
                  {Array.isArray(
                    routeGeometry
                  ) &&
                    routeGeometry.length >=
                      2 && (
                      <Polyline
                        positions={
                          routeGeometry
                        }
                        pathOptions={{
                          color:
                            "#FFC900",
                          weight: 6,
                          opacity: 0.9,
                        }}
                      />
                    )}

                </MapContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center bg-surface-alt text-center p-6">
                  <MapPin className="w-10 h-10 text-muted mb-3" />

                  <p className="font-semibold text-brand-black">
                    Map location unavailable
                  </p>

                  <p className="text-xs text-muted mt-1">
                    Location coordinates are not available
                    for this booking yet.
                  </p>
                </div>
              )}

            </div>

            {/* ROUTE INFO */}
            {status !== "delivered" && (
              <div className="px-5 py-4 border-t border-surface-alt">

                {routeLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculating road route...
                  </div>
                ) : route?.selected ? (
                  <>
                    <div className="grid grid-cols-3 gap-2">

                      <div className="bg-surface-alt rounded-2xl p-3">
                        <p className="text-[10px] text-muted">
                          Distance
                        </p>

                        <p className="font-bold text-brand-black text-sm mt-1">
                          {formatDistance(
                            routeDistance
                          )}
                        </p>
                      </div>

                      <div className="bg-surface-alt rounded-2xl p-3">
                        <p className="text-[10px] text-muted">
                          ETA
                        </p>

                        <p className="font-bold text-brand-black text-sm mt-1">
                          {formatDuration(
                            routeDuration
                          )}
                        </p>
                      </div>

                      <div className="bg-surface-alt rounded-2xl p-3">
                        <p className="text-[10px] text-muted">
                          Arrival
                        </p>

                        <p className="font-bold text-brand-black text-sm mt-1">
                          {getArrivalTime(
                            routeDuration
                          )}
                        </p>
                      </div>

                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        calculateRoute(true)
                      }
                      className="mt-3 text-xs font-semibold text-brand-black bg-brand-yellow px-3 py-2 rounded-xl"
                    >
                      Refresh route
                    </button>
                  </>
                ) : routeError ? (
                  <div className="flex items-start gap-2 text-xs text-danger">
                    <RouteIcon className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {routeError}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    Waiting for live driver coordinates...
                  </p>
                )}

                {lastRouteAt && (
                  <p className="text-[10px] text-muted mt-2">
                    Route updated{" "}
                    {lastRouteAt.toLocaleTimeString(
                      "en-IN",
                      {
                        hour:
                          "2-digit",
                        minute:
                          "2-digit",
                      }
                    )}
                  </p>
                )}

              </div>
            )}

            {/* MAP LEGEND */}
            <div className="px-5 py-4 flex flex-wrap gap-4 text-xs text-muted">

              {liveDriver && (
                <div className="flex items-center gap-2">
                  <span className="text-base">
                    🚚
                  </span>
                  Driver
                </div>
              )}

              {pickup && (
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 bg-brand-yellow rounded-full" />
                  Pickup
                </div>
              )}

              {drop && (
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 bg-brand-black rounded-full" />
                  Destination
                </div>
              )}

              {route?.selected && (
                <div className="flex items-center gap-2">
                  <span className="w-5 h-1.5 bg-brand-yellow rounded-full" />
                  Road route
                </div>
              )}

            </div>

          </div>
        )}

        {/* PENDING */}
        {status === "pending" && (
          <div className="bg-white rounded-3xl p-10 text-center shadow-sm space-y-4 mt-6">

            <Loader2
              className="w-16 h-16 text-brand-yellow animate-spin mx-auto"
              strokeWidth={3}
            />

            <h3 className="font-display font-bold text-brand-black text-lg">
              Finding your driver
            </h3>

            <p className="text-sm text-muted max-w-xs mx-auto">
              Matching your goods with the nearest verified vehicle.
            </p>

            <div className="flex items-center justify-center gap-2 text-xs text-muted pt-2">
              <span className="w-2 h-2 rounded-full bg-brand-yellow animate-pulse" />
              Looking for available drivers...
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
                    {driver.phone || "Phone unavailable"}
                  </p>

                  <span className="inline-flex items-center gap-0.5 text-[11px] font-display font-bold text-brand-black mt-0.5">
                    View driver profile &amp; ratings
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </span>
                </div>
              </button>

              {driver.phone && (
                <a
                  href={`tel:${String(driver.phone).replace(/[^+\d]/g, "")}`}
                  aria-label={`Call ${driver.name || "driver"}`}
                  title={`Call ${driver.name || "driver"}`}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-brand-yellow hover:brightness-95 text-brand-black shrink-0 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>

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

              <span className="font-display font-bold text-brand-black">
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
            ) : (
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
            )}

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
    </div>
  );
}
