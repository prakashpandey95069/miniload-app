import React, { useEffect, useState } from 'react';
import {
  IndianRupee,
  CheckCircle2,
  Package,
  MapPin,
  Loader2,
  AlertCircle,
  Navigation,
  Phone,
  RefreshCw,
  WalletCards,
  Banknote,
  Smartphone,
  CreditCard,
  ExternalLink,
  KeyRound,
  Route as RouteIcon,
} from 'lucide-react';

import {
  getAvailableBookings,
  acceptBooking,
  updateBookingStatus,
  getMyDriverBookings,
  markPaymentPaid,
} from '../../services/bookingService';

import { useAuth } from '../../context/AuthContext';
import { connectSocket } from '../../services/socket';
import { buildGoogleMapsDirectionsUrl } from '../../services/routeService';
import DriverKycForm from '../../components/DriverKycForm';
import DriverRouteOptimizer from '../../components/DriverRouteOptimizer';
import PushOptInBanner from '../../components/PushOptInBanner';
import ProfileNotificationSettings from '../../components/ProfileNotificationSettings';
import ReferralRewardsCard from '../../components/ReferralRewardsCard';

// --------------------------------------------------
// STATUS
// --------------------------------------------------

const NEXT_STATUS = {
  accepted: 'picked_up',
  picked_up: 'delivered',
};

const STATUS_LABEL = {
  accepted: 'Mark as picked up',
  picked_up: 'Mark as delivered',
};

export default function DriverDashboard() {
  const { user } = useAuth();

  const [available, setAvailable] = useState([]);
  const [myTrips, setMyTrips] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionLoadingId, setActionLoadingId] =
    useState(null);

  const [paymentLoadingId, setPaymentLoadingId] =
    useState(null);

  const [refreshing, setRefreshing] = useState(false);

  const [otpInputs, setOtpInputs] = useState({});
  // --------------------------------------------------
  // DRIVER LIVE LOCATION
  // --------------------------------------------------

  const [driverLocation, setDriverLocation] =
    useState(null);
  const [previewTrip, setPreviewTrip] = useState(null);

  // --------------------------------------------------
  // LOAD DATA
  // --------------------------------------------------

  const loadData = async (showRefresh = false) => {
    setError('');

    if (showRefresh) setRefreshing(true);

    try {
      const [
        availableData,
        myTripsData,
      ] = await Promise.all([
        getAvailableBookings(),
        getMyDriverBookings(),
      ]);

      setAvailable(
        availableData.bookings || []
      );

      setMyTrips(
        myTripsData.bookings || []
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      if (showRefresh) setRefreshing(false);
    }
  };

  // --------------------------------------------------
  // INITIAL DATA
  // --------------------------------------------------

  useEffect(() => {
    if (!user?.is_verified) return;

    loadData();
  }, [user?.is_verified]);

  // --------------------------------------------------
  // SOCKET + GPS
  // --------------------------------------------------

  useEffect(() => {
    if (!user?.is_verified) return;

    if (!navigator.geolocation) {
      setError(
        'Geolocation is not supported by this browser.'
      );

      return;
    }

    const socket = connectSocket();

    if (!socket) {
      setError(
        'Unable to connect to server.'
      );

      return;
    }

    const getUpiQrValue = (trip) => {
  const upiId =
    import.meta.env.VITE_MINILOAD_UPI_ID;

  const upiName =
    import.meta.env.VITE_MINILOAD_UPI_NAME ||
    'MiniLoad';

  if (!upiId) {
    throw new Error(
      'UPI ID is not configured.'
    );
  }

  const amount = Number(
    trip.estimated_fare
  ).toFixed(2);

  const transactionNote =
    `MiniLoad Booking #${trip.id}`;

  return (
    `upi://pay?` +
    `pa=${encodeURIComponent(upiId)}` +
    `&pn=${encodeURIComponent(upiName)}` +
    `&am=${amount}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent(transactionNote)}`
  );
};

    // ----------------------------------------------
    // NEW BOOKING
    // ----------------------------------------------

    const handleNewBooking = (booking) => {
      setAvailable((prev) => {
        const exists = prev.some(
          (item) => item.id === booking.id
        );

        if (exists) {
          return prev;
        }

        return [
          ...prev,
          booking,
        ];
      });
    };

    // ----------------------------------------------
    // BOOKING TAKEN
    // ----------------------------------------------

    const handleBookingTaken = ({
      bookingId,
    }) => {
      setAvailable((prev) =>
        prev.filter(
          (booking) =>
            booking.id !== bookingId
        )
      );
      setPreviewTrip((prev) =>
        prev && prev.id === bookingId ? null : prev
      );
    };

    const handleBookingCancelled = (cancelledBooking) => {
      if (!cancelledBooking?.id) return;

      setAvailable((prev) =>
        prev.filter((booking) => booking.id !== cancelledBooking.id)
      );

      setMyTrips((prev) =>
        prev.map((trip) =>
          trip.id === cancelledBooking.id
            ? { ...trip, status: 'cancelled' }
            : trip
        )
      );

      setPreviewTrip((prev) =>
        prev && prev.id === cancelledBooking.id ? null : prev
      );
    };

    const handleUpiReferenceSubmitted = ({ bookingId, paymentReference }) => {
      if (!bookingId) return;
      setMyTrips((prev) =>
        prev.map((trip) =>
          String(trip.id) === String(bookingId)
            ? { ...trip, payment_reference: paymentReference }
            : trip
        )
      );
    };

    const handlePaymentCompleted = ({
      bookingId,
      paymentStatus,
      paymentMethod,
      paidAt,
    }) => {
      if (!bookingId) return;
      setMyTrips((prev) =>
        prev.map((trip) =>
          String(trip.id) === String(bookingId)
            ? {
                ...trip,
                payment_status: paymentStatus || 'paid',
                payment_method: paymentMethod || trip.payment_method,
                paid_at: paidAt || trip.paid_at,
              }
            : trip
        )
      );
    };

    socket.on(
      'new-booking',
      handleNewBooking
    );

    socket.on(
      'booking-taken',
      handleBookingTaken
    );

    socket.on(
      'booking-cancelled',
      handleBookingCancelled
    );

    socket.on(
      'upi-reference-submitted',
      handleUpiReferenceSubmitted
    );

    socket.on(
      'payment-completed',
      handlePaymentCompleted
    );

    // ----------------------------------------------
    // DRIVER GPS
    // ----------------------------------------------

    const watchId =
      navigator.geolocation.watchPosition(
        (position) => {
          const latitude =
            position.coords.latitude;

          const longitude =
            position.coords.longitude;

          const currentLocation = {
            lat: latitude,
            lng: longitude,
          };

          // Local map marker
          setDriverLocation(
            currentLocation
          );

          console.log(
            '🚚 Driver location:',
            currentLocation
          );

          // Send location to backend
          socket.emit(
            'driver-location-update',
            {
              latitude,
              longitude,
            }
          );
        },

        (locationError) => {
          console.warn(
            'Driver geolocation unavailable:',
            locationError?.code,
            locationError?.message
          );

          if (locationError?.code === 1) {
            setError(
              'Please allow location access to use live tracking.'
            );
          }
        },

        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        }
      );

    // ----------------------------------------------
    // CLEANUP
    // ----------------------------------------------

    return () => {
      navigator.geolocation.clearWatch(
        watchId
      );

      socket.off(
        'new-booking',
        handleNewBooking
      );

      socket.off(
        'booking-taken',
        handleBookingTaken
      );

      socket.off(
        'booking-cancelled',
        handleBookingCancelled
      );

      socket.off(
        'upi-reference-submitted',
        handleUpiReferenceSubmitted
      );

      socket.off(
        'payment-completed',
        handlePaymentCompleted
      );
    };
  }, [user?.is_verified]);

  // --------------------------------------------------
  // ACCEPT
  // --------------------------------------------------

  const handleAccept = async (id) => {
    setActionLoadingId(id);
    setError('');

    try {
      await acceptBooking(id);
      setPreviewTrip((prev) => (prev && prev.id === id ? null : prev));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // --------------------------------------------------
  // STATUS UPDATE
  // --------------------------------------------------

  const handleStatusUpdate = async (
    id,
    currentStatus,
    requiresOtp = false
  ) => {
    const nextStatus =
      NEXT_STATUS[currentStatus];

    if (!nextStatus) return;

    const enteredOtp = (otpInputs[id] || '').trim();
    if (requiresOtp && !/^\d{4}$/.test(enteredOtp)) {
      setError(
        nextStatus === 'picked_up'
          ? 'Enter the 4-digit Pickup OTP from the customer before marking picked up.'
          : 'Enter the 4-digit Delivery OTP from the customer before marking delivered.'
      );
      return;
    }

    setActionLoadingId(id);
    setError('');

    try {
      await updateBookingStatus(
        id,
        nextStatus,
        requiresOtp ? enteredOtp : undefined
      );

      setOtpInputs((prev) => ({ ...prev, [id]: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // --------------------------------------------------
  // PAYMENT
  // --------------------------------------------------

  const handlePayment = async (bookingId, paymentMethod) => {
    setPaymentLoadingId(`${bookingId}-${paymentMethod}`);
    setError('');

    try {
      await markPaymentPaid(bookingId, paymentMethod);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setPaymentLoadingId(null);
    }
  };

  // --------------------------------------------------
  // STATS
  // --------------------------------------------------

  const activeTrips =
    myTrips.filter(
      (trip) =>
        trip.status === 'accepted' ||
        trip.status === 'picked_up'
    );

  const pendingPaymentTrips =
    myTrips.filter(
      (trip) =>
        trip.status === 'delivered' &&
        trip.payment_status !== 'paid'
    );

  const completedToday =
    myTrips.filter(
      (trip) =>
        trip.status === 'delivered'
    ).length;

  const paidTrips =
    myTrips.filter(
      (trip) =>
        trip.status === 'delivered' &&
        trip.payment_status === 'paid'
    );

  const earnings =
    myTrips
      .filter(
        (trip) =>
          trip.status === 'delivered'
      )
      .reduce(
        (sum, trip) =>
          sum +
          Number(trip.estimated_fare),
        0
      );

  // --------------------------------------------------
  // ACTIVE TRIP MAP DATA
  // --------------------------------------------------

  const activeTrip =
    activeTrips[0] || null;

  // --------------------------------------------------
  // VERIFICATION / DRIVER KYC
  // --------------------------------------------------

  if (!user?.is_verified) {
    return <DriverKycForm />;
  }

    // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="min-h-screen bg-surface font-body">

      {/* HEADER */}

      <div className="bg-brand-black px-6 pt-6 pb-16">

        <p className="text-brand-yellow font-display font-semibold text-sm">
          Driver
        </p>

        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-white font-display font-extrabold text-2xl mt-1">
              Today's overview
            </h1>
          </div>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-50"
            title="Refresh dashboard"
          >
            <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

      </div>

      <div className="max-w-2xl mx-auto px-4 -mt-10 relative z-10 space-y-5 pb-10">

        <PushOptInBanner />

        {/* STATS */}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">

          <div className="bg-white rounded-2xl p-4 shadow-sm text-center">

            <IndianRupee className="w-5 h-5 text-success mx-auto mb-2" />

            <p className="font-display font-extrabold text-lg text-brand-black">
              ₹{earnings}
            </p>

            <p className="text-xs text-muted">
              Earned
            </p>

          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm text-center">

            <CheckCircle2 className="w-5 h-5 text-brand-black mx-auto mb-2" />

            <p className="font-display font-extrabold text-lg text-brand-black">
              {completedToday}
            </p>

            <p className="text-xs text-muted">
              Completed
            </p>

          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm text-center">

            <Navigation className="w-5 h-5 text-brand-yellow mx-auto mb-2" />

            <p className="font-display font-extrabold text-lg text-brand-black">
              {activeTrips.length}
            </p>

            <p className="text-xs text-muted">
              Active
            </p>

          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm text-center">

            <WalletCards className="w-5 h-5 text-brand-yellow mx-auto mb-2" />

            <p className="font-display font-extrabold text-lg text-brand-black">
              {pendingPaymentTrips.length}
            </p>

            <p className="text-xs text-muted">
              Payment Due
            </p>

          </div>

        </div>

        {/* ERROR */}

        {error && (
          <div className="bg-danger/10 border border-danger/20 rounded-2xl p-4 flex items-center gap-2 text-danger text-sm">

            <AlertCircle className="w-5 h-5 shrink-0" />

            {error}

          </div>
        )}

        {/* LOADING */}

        {loading ? (
          <div className="text-center py-10">

            <Loader2 className="w-7 h-7 text-brand-black animate-spin mx-auto" />

          </div>
        ) : (
          <>

            {/* ===================================== */}
            {/* ACTIVE TRIP */}
            {/* ===================================== */}

            {activeTrips.length > 0 && (
              <div>

                <h3 className="font-display font-bold text-brand-black mb-3">
                  Your active trip
                </h3>

                {/* TRAFFIC-AWARE ROUTE OPTIMIZER (GOOGLE MAPS PLATFORM) */}

                <DriverRouteOptimizer
                  trip={activeTrip}
                  driverLocation={driverLocation}
                />

                {/* ACTIVE TRIP CARD */}

                <div className="space-y-3">

                  {activeTrips.map((trip) => (

                    <div
                      key={trip.id}
                      className="bg-white rounded-2xl p-4 shadow-sm border-2 border-brand-yellow"
                    >

                      <div className="flex items-center justify-between mb-2">

                        <span className="text-xs font-semibold text-muted">
                          #{trip.id}
                        </span>

                        <span className="font-display font-extrabold text-brand-black">
                          ₹{trip.estimated_fare}
                        </span>

                      </div>

                      <div className="flex items-center gap-2 text-sm text-brand-black mb-1">

                        <Package className="w-4 h-4" />

                        {trip.goods_category}
                        {' '}
                        ({trip.approx_weight} kg)

                      </div>

                      <div className="flex items-center gap-2 text-xs text-muted mb-3">

                        <MapPin className="w-3.5 h-3.5" />

                        <span className="line-clamp-2">
                          {trip.pickup_address}
                          {' → '}
                          {trip.drop_address}
                        </span>

                      </div>

                      <div className="grid grid-cols-2 gap-2 mb-3">
                        <a
                          href={buildGoogleMapsDirectionsUrl({
                            origin: driverLocation,
                            destination: {
                              lat: trip.pickup_lat,
                              lng: trip.pickup_lng,
                            },
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="border border-brand-black text-brand-black py-2.5 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-2"
                        >
                          <Navigation className="w-4 h-4" />
                          Pickup
                        </a>

                        <a
                          href={buildGoogleMapsDirectionsUrl({
                            origin: driverLocation,
                            destination: {
                              lat: trip.drop_lat,
                              lng: trip.drop_lng,
                            },
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="border border-brand-yellow bg-brand-yellow/20 text-brand-black py-2.5 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-2"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Destination
                        </a>
                      </div>

                      {trip.customer_phone && (
                        <a
                          href={`tel:${trip.customer_phone}`}
                          className="w-full border border-surface-alt text-brand-black py-2.5 rounded-xl text-sm font-display font-bold flex items-center justify-center gap-2 mb-3"
                        >
                          <Phone className="w-4 h-4" />
                          Call Customer
                        </a>
                      )}

                      {(() => {
                        const requiresOtp =
                          (trip.status === 'accepted' && trip.requires_pickup_otp) ||
                          (trip.status === 'picked_up' && trip.requires_delivery_otp);
                        const otpLabel =
                          trip.status === 'accepted'
                            ? 'Customer Pickup OTP'
                            : 'Customer Delivery OTP';

                        return (
                          <div className="space-y-2.5">
                            {requiresOtp && (
                              <div className="bg-surface-alt rounded-xl p-3">
                                <label
                                  htmlFor={`handover-otp-${trip.id}`}
                                  className="flex items-center gap-1.5 text-xs font-semibold text-brand-black mb-1.5"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-brand-black" />
                                  {otpLabel} (4 digits)
                                </label>
                                <input
                                  id={`handover-otp-${trip.id}`}
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={4}
                                  placeholder="Enter 4-digit OTP"
                                  value={otpInputs[trip.id] || ''}
                                  onChange={(e) => {
                                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    setOtpInputs((prev) => ({
                                      ...prev,
                                      [trip.id]: digitsOnly,
                                    }));
                                  }}
                                  className="w-full bg-white rounded-lg px-3.5 py-2.5 text-sm font-display font-bold tracking-[0.25em] text-brand-black placeholder:tracking-normal placeholder:font-normal placeholder:text-muted outline-none border border-black/10 focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/30 tabular-nums"
                                />
                              </div>
                            )}

                            <button
                              onClick={() =>
                                handleStatusUpdate(
                                  trip.id,
                                  trip.status,
                                  requiresOtp
                                )
                              }
                              disabled={
                                actionLoadingId ===
                                trip.id
                              }
                              className="w-full bg-brand-yellow disabled:opacity-50 text-brand-black font-display font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2"
                            >
                              {actionLoadingId ===
                              trip.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : requiresOtp ? (
                                `Verify OTP & ${STATUS_LABEL[trip.status]}`
                              ) : (
                                STATUS_LABEL[trip.status]
                              )}
                            </button>
                          </div>
                        );
                      })()}

                    </div>

                  ))}

                </div>

              </div>
            )}

            {/* ===================================== */}
            {/* PAYMENT */}
            {/* ===================================== */}

            {pendingPaymentTrips.length > 0 && (
              <div className="space-y-3">

                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-bold text-brand-black">
                      Collect Payment
                    </h3>
                    <p className="text-xs text-muted mt-1">
                      Delivery completed — collect the fare from customer
                    </p>
                  </div>

                  <span className="bg-brand-yellow text-brand-black text-xs font-bold px-3 py-1.5 rounded-full">
                    {pendingPaymentTrips.length} due
                  </span>
                </div>

                {pendingPaymentTrips.map((trip) => (
                  <div
                    key={trip.id}
                    className="bg-white rounded-3xl p-5 shadow-sm border-2 border-brand-yellow"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-brand-yellow flex items-center justify-center">
                          <WalletCards className="w-5 h-5 text-brand-black" />
                        </div>
                        <div>
                          <h4 className="font-display font-bold text-brand-black">
                            Payment for Trip #{trip.id}
                          </h4>
                          <p className="text-xs text-muted mt-1">
                            Delivery completed
                          </p>
                        </div>
                      </div>

                      <CheckCircle2 className="w-6 h-6 text-success" />
                    </div>

                    <div className="bg-surface-alt rounded-2xl p-4 mb-4">
                      <p className="text-xs text-muted">Amount to collect</p>
                      <p className="text-3xl font-display font-extrabold text-brand-black mt-1 tabular-nums">
                        ₹{trip.estimated_fare}
                      </p>
                      {trip.payment_reference && (
                        <div className="mt-3 pt-2.5 border-t border-black/8">
                          <p className="text-[11px] text-muted">
                            Customer submitted UPI UTR Reference
                          </p>
                          <p className="font-display font-bold text-sm text-success mt-0.5 tabular-nums">
                            {trip.payment_reference}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-muted mb-4 flex items-start gap-2">
                      <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>
                        {trip.pickup_address}
                        {' → '}
                        {trip.drop_address}
                      </span>
                    </div>

                    <p className="text-sm font-display font-bold text-brand-black mb-3">
                      Select payment method
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handlePayment(trip.id, 'cash')}
                        disabled={paymentLoadingId !== null}
                        className="bg-brand-black text-white py-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {paymentLoadingId === `${trip.id}-cash` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Banknote className="w-4 h-4" />
                            Cash
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePayment(trip.id, 'upi')}
                        disabled={paymentLoadingId !== null}
                        className="bg-brand-yellow text-brand-black py-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {paymentLoadingId === `${trip.id}-upi` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Smartphone className="w-4 h-4" />
                            UPI
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePayment(trip.id, 'online')}
                        disabled={paymentLoadingId !== null}
                        className="bg-white border-2 border-brand-black text-brand-black py-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {paymentLoadingId === `${trip.id}-online` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <CreditCard className="w-4 h-4" />
                            Online
                          </>
                        )}
                      </button>
                    </div>

                    <div className="mt-4 bg-brand-yellow/10 rounded-xl p-3">
                      <p className="text-xs text-muted text-center">
                        Confirm only after receiving ₹{trip.estimated_fare} from the customer.
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ===================================== */}
            {/* PAYMENT HISTORY */}
            {/* ===================================== */}

            {paidTrips.length > 0 && (
              <div>
                <h3 className="font-display font-bold text-brand-black mb-3">
                  Recent paid trips
                </h3>

                <div className="space-y-2">
                  {paidTrips.slice(0, 3).map((trip) => (
                    <div
                      key={`paid-${trip.id}`}
                      className="bg-white rounded-2xl p-4 shadow-sm flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-display font-bold text-brand-black">
                          Trip #{trip.id}
                        </p>
                        <p className="text-xs text-muted mt-1">
                          {trip.payment_method?.toUpperCase() || 'PAID'}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-display font-extrabold text-brand-black">
                          ₹{trip.estimated_fare}
                        </p>
                        <p className="text-xs text-success font-semibold mt-1">
                          Paid
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ===================================== */}
            {/* NEW REQUESTS */}
            {/* ===================================== */}

            <div>

              <h3 className="font-display font-bold text-brand-black mb-3">
                New requests ({available.length})
              </h3>

              {previewTrip && (
                <DriverRouteOptimizer
                  trip={previewTrip}
                  driverLocation={driverLocation}
                  isPreview={true}
                  onClosePreview={() => setPreviewTrip(null)}
                />
              )}

              {available.length === 0 && (
                <p className="text-sm text-muted bg-white p-5 rounded-2xl text-center">
                  No new requests right now.
                </p>
              )}

              <div className="space-y-3">

                {available.map((request) => {
                  const isPreviewing = previewTrip?.id === request.id;

                  return (
                    <div
                      key={request.id}
                      className={`bg-white rounded-2xl p-4 shadow-sm border transition-colors ${
                        isPreviewing
                          ? 'border-brand-yellow'
                          : 'border-transparent'
                      }`}
                    >

                      <div className="flex items-center justify-between mb-2">

                        <span className="text-xs font-semibold text-muted">
                          #{request.id}
                        </span>

                        <span className="font-display font-extrabold text-brand-black tabular-nums">
                          ₹{request.estimated_fare}
                        </span>

                      </div>

                      <div className="flex items-center gap-2 text-sm text-brand-black mb-1">

                        <Package className="w-4 h-4" />

                        {request.goods_category}
                        {' '}
                        ({request.approx_weight} kg)

                        {request.is_fragile && (
                          <span className="text-danger text-xs font-semibold">
                            • Fragile
                          </span>
                        )}

                      </div>

                      <div className="flex items-center gap-2 text-xs text-muted mb-3">

                        <MapPin className="w-3.5 h-3.5 shrink-0" />

                        <span>
                          {request.pickup_address}
                          {' → '}
                          {request.drop_address}
                        </span>

                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewTrip(isPreviewing ? null : request)
                          }
                          className={`w-full font-display font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 border transition-colors ${
                            isPreviewing
                              ? 'bg-brand-yellow border-brand-yellow text-[#15140F]'
                              : 'bg-surface-alt border-black/10 dark:border-white/15 text-brand-black hover:bg-black/10 dark:hover:bg-white/10'
                          }`}
                        >
                          <RouteIcon className="w-4 h-4" />
                          {isPreviewing ? 'Hide Route' : 'Optimize Route'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleAccept(
                              request.id
                            )
                          }
                          disabled={
                            actionLoadingId ===
                            request.id
                          }
                          className="w-full bg-brand-black disabled:opacity-50 text-white font-display font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2"
                        >

                          {actionLoadingId ===
                          request.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              Accept
                            </>
                          )}

                        </button>
                      </div>

                    </div>
                  );
                })}

              </div>

            </div>

          </>
        )}

        <ReferralRewardsCard />

        <ProfileNotificationSettings />

      </div>
    </div>
  );
}