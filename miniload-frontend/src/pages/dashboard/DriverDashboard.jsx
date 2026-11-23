import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  IndianRupee,
  CheckCircle2,
  Package,
  MapPin,
  Loader2,
  AlertCircle,
  Navigation,
  ShieldAlert,
  Truck,
  Phone,
  RefreshCw,
  WalletCards,
  Banknote,
  Smartphone,
  CreditCard,
  ExternalLink,
} from 'lucide-react';

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import {
  getAvailableBookings,
  acceptBooking,
  updateBookingStatus,
  getMyDriverBookings,
  markPaymentPaid,
} from '../../services/bookingService';

import { useAuth } from '../../context/AuthContext';
import { connectSocket } from '../../services/socket';
import { getRoute } from '../../services/routeService';

// --------------------------------------------------
// LEAFLET DEFAULT ICON
// --------------------------------------------------

delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',

  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',

  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// --------------------------------------------------
// DRIVER ICON
// --------------------------------------------------

const driverIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width:42px;
      height:42px;
      background:#FFC900;
      border:4px solid #15140F;
      border-radius:50%;
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:20px;
      box-shadow:0 3px 10px rgba(0,0,0,0.3);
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

function DriverMapController({
  driverLocation,
  pickup,
  drop,
}) {
  const map = useMap();

  useEffect(() => {
    const points = [];

    if (driverLocation) {
      points.push([
        driverLocation.lat,
        driverLocation.lng,
      ]);
    }

    if (pickup) {
      points.push([
        pickup.lat,
        pickup.lng,
      ]);
    }

    if (drop) {
      points.push([
        drop.lat,
        drop.lng,
      ]);
    }

    if (points.length === 0) return;

    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }

    const bounds = L.latLngBounds(points);

    map.fitBounds(bounds, {
      padding: [40, 40],
    });
  }, [
    driverLocation,
    pickup,
    drop,
    map,
  ]);

  return null;
}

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

  const [upiBooking, setUpiBooking] = useState(null);
  // --------------------------------------------------
  // DRIVER LIVE LOCATION
  // --------------------------------------------------

  const [driverLocation, setDriverLocation] =
    useState(null);

  const [route, setRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeUpdatedAt, setRouteUpdatedAt] = useState(null);
  const lastRoutedLocation = React.useRef(null);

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
    };

    socket.on(
      'new-booking',
      handleNewBooking
    );

    socket.on(
      'booking-taken',
      handleBookingTaken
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
          console.error(
            'Location error:',
            locationError
          );

          if (
            locationError.code === 1
          ) {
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
    currentStatus
  ) => {
    const nextStatus =
      NEXT_STATUS[currentStatus];

    if (!nextStatus) return;

    setActionLoadingId(id);
    setError('');

    try {
      await updateBookingStatus(
        id,
        nextStatus
      );

      setRoute(null);
      lastRoutedLocation.current = null;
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
  // HELPERS
  // --------------------------------------------------

  const openNavigation = (lat, lng) => {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      return;
    }

    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // --------------------------------------------------
  // VERIFICATION
  // --------------------------------------------------

  if (!user?.is_verified) {
    return (
      <div className="min-h-screen bg-surface font-body flex items-center justify-center p-6">

        <div className="bg-white rounded-3xl shadow-lg p-8 max-w-sm text-center space-y-3">

          <ShieldAlert
            className="w-12 h-12 text-brand-yellow mx-auto"
          />

          <h2 className="font-display font-bold text-xl text-brand-black">
            Verification pending
          </h2>

          <p className="text-sm text-muted">
            Your driver account is under review.
            You'll be able to accept requests once
            an admin approves it.
          </p>

        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // STATS
  // --------------------------------------------------

  const activeTrips =
    myTrips.filter(
      (trip) =>
        trip.status !== 'delivered'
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

  const pickup =
    activeTrip &&
    Number.isFinite(
      Number(
        activeTrip.pickup_lat
      )
    ) &&
    Number.isFinite(
      Number(
        activeTrip.pickup_lng
      )
    )
      ? {
          lat: Number(
            activeTrip.pickup_lat
          ),
          lng: Number(
            activeTrip.pickup_lng
          ),
        }
      : null;

  const drop =
    activeTrip &&
    Number.isFinite(
      Number(
        activeTrip.drop_lat
      )
    ) &&
    Number.isFinite(
      Number(
        activeTrip.drop_lng
      )
    )
      ? {
          lat: Number(
            activeTrip.drop_lat
          ),
          lng: Number(
            activeTrip.drop_lng
          ),
        }
      : null;

  const mapCenter =
    driverLocation ||
    pickup ||
    drop || {
      lat: 27.4924,
      lng: 77.6737,
    };

  // --------------------------------------------------
  // REAL ROAD ROUTE + ETA
  // --------------------------------------------------

  const calculateDriverRoute = async (force = false) => {
    if (!activeTrip || !driverLocation) return;

    const destination =
      activeTrip.status === 'picked_up'
        ? drop
        : pickup;

    if (!destination) return;

    if (!force && lastRoutedLocation.current) {
      const latDiff = Math.abs(
        driverLocation.lat - lastRoutedLocation.current.lat
      );
      const lngDiff = Math.abs(
        driverLocation.lng - lastRoutedLocation.current.lng
      );

      // Roughly 30m movement threshold.
      if (latDiff < 0.0003 && lngDiff < 0.0003) return;
    }

    setRouteLoading(true);

    try {
      const routes = await getRoute({
        start: driverLocation,
        end: destination,
        alternatives: true,
      });

      if (!routes.length) {
        throw new Error('No route found.');
      }

      setRoute({
        routes,
        selected: routes[0],
        phase: activeTrip.status === 'picked_up' ? 'delivery' : 'pickup',
      });

      lastRoutedLocation.current = driverLocation;
      setRouteUpdatedAt(new Date());
    } catch (err) {
      console.error('Route error:', err);
      setError('Unable to calculate road route right now.');
    } finally {
      setRouteLoading(false);
    }
  };

  useEffect(() => {
    if (!activeTrip || !driverLocation) {
      setRoute(null);
      lastRoutedLocation.current = null;
      return;
    }

    const timer = setTimeout(() => {
      calculateDriverRoute();
    }, 700);

    return () => clearTimeout(timer);
  }, [
    activeTrip?.id,
    activeTrip?.status,
    driverLocation?.lat,
    driverLocation?.lng,
    pickup?.lat,
    pickup?.lng,
    drop?.lat,
    drop?.lng,
  ]);

  const selectedRoute = route?.selected || null;

  const formatDistance = (meters) => {
    const value = Number(meters);
    if (!Number.isFinite(value) || value <= 0) return '0 m';
    if (value < 1000) return `${Math.round(value)} m`;
    return `${(value / 1000).toFixed(1)} km`;
  };

  const formatDuration = (seconds) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return '0 min';

    const minutes = Math.ceil(value / 60);
    if (minutes < 60) return `${minutes} min`;

    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    return remaining === 0
      ? `${hours} hr`
      : `${hours} hr ${remaining} min`;
  };

  const getArrivalTime = (seconds) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value < 0) return '--';

    const arrival = new Date(Date.now() + value * 1000);
    return arrival.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // --------------------------------------------------
  // ROUTE DATA
  // --------------------------------------------------

  const routePoints = selectedRoute?.geometry || [];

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

                {/* REAL-TIME ETA */}

                {selectedRoute && (
                  <div className="bg-white rounded-2xl p-4 shadow-sm mb-4 border border-brand-yellow/40">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="text-xs text-muted">
                          {route.phase === 'delivery'
                            ? 'Estimated delivery'
                            : 'Estimated arrival at pickup'}
                        </p>
                        <p className="text-2xl font-display font-extrabold text-brand-black mt-1">
                          {formatDuration(selectedRoute.duration)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted">Arrival</p>
                        <p className="font-display font-bold text-brand-black">
                          {getArrivalTime(selectedRoute.duration)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-surface-alt rounded-xl p-3">
                        <p className="text-[11px] text-muted">Distance</p>
                        <p className="font-display font-bold mt-1">
                          {formatDistance(selectedRoute.distance)}
                        </p>
                      </div>
                      <div className="bg-surface-alt rounded-xl p-3">
                        <p className="text-[11px] text-muted">Travel time</p>
                        <p className="font-display font-bold mt-1">
                          {formatDuration(selectedRoute.duration)}
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted text-center mt-3">
                      {routeLoading
                        ? 'Updating route...'
                        : routeUpdatedAt
                        ? 'Route updated just now'
                        : 'Recommended road route'}
                    </p>
                  </div>
                )}

                {/* LIVE MAP */}

                <div className="bg-white rounded-3xl overflow-hidden shadow-sm mb-4">

                  <div className="px-5 py-4 flex items-center justify-between">

                    <div>

                      <h3 className="font-display font-bold text-brand-black">
                        Live navigation
                      </h3>

                      <p className="text-xs text-muted mt-1">
                        Your location is being updated live
                      </p>

                    </div>

                    <div className="flex items-center gap-1 text-success text-xs font-semibold">

                      <span className="w-2 h-2 bg-success rounded-full animate-pulse" />

                      LIVE

                    </div>

                  </div>

                  <div className="h-[350px] w-full">

                    {pickup || drop || driverLocation ? (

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
                          attribution='&copy; OpenStreetMap contributors'
                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />

                        <DriverMapController
                          driverLocation={
                            driverLocation
                          }
                          pickup={pickup}
                          drop={drop}
                        />

                        {/* DRIVER */}

                        {driverLocation && (
                          <Marker
                            position={[
                              driverLocation.lat,
                              driverLocation.lng,
                            ]}
                            icon={driverIcon}
                          >

                            <Popup>
                              <strong>
                                You
                              </strong>

                              <br />

                              Current location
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
                                Customer Pickup
                              </strong>

                              <br />

                              {activeTrip.pickup_address}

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

                              {activeTrip.drop_address}

                            </Popup>

                          </Marker>
                        )}

                        {/* ROUTE */}

                        {routePoints.length > 1 && (
                          <Polyline
                            positions={routePoints}
                            pathOptions={{
                              color: '#FFC900',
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
                          Booking coordinates are not available yet.
                        </p>

                      </div>

                    )}

                  </div>

                  {/* MAP INFO */}

                  <div className="px-5 py-4 flex flex-wrap gap-4 text-xs text-muted">

                    {driverLocation && (
                      <div className="flex items-center gap-2">

                        <span className="text-base">
                          🚚
                        </span>

                        Your location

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

                  </div>

                </div>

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
                        <button
                          type="button"
                          onClick={() =>
                            openNavigation(
                              trip.pickup_lat,
                              trip.pickup_lng
                            )
                          }
                          className="border border-brand-black text-brand-black py-2.5 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-2"
                        >
                          <Navigation className="w-4 h-4" />
                          Pickup
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openNavigation(
                              trip.drop_lat,
                              trip.drop_lng
                            )
                          }
                          className="border border-brand-yellow bg-brand-yellow/20 text-brand-black py-2.5 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-2"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Destination
                        </button>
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

                      <button
                        onClick={() =>
                          handleStatusUpdate(
                            trip.id,
                            trip.status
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
                        ) : (
                          STATUS_LABEL[
                            trip.status
                          ]
                        )}

                      </button>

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
                      <p className="text-3xl font-display font-extrabold text-brand-black mt-1">
                        ₹{trip.estimated_fare}
                      </p>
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

              {available.length === 0 && (
                <p className="text-sm text-muted bg-white p-5 rounded-2xl text-center">
                  No new requests right now.
                </p>
              )}

              <div className="space-y-3">

                {available.map((request) => (

                  <div
                    key={request.id}
                    className="bg-white rounded-2xl p-4 shadow-sm"
                  >

                    <div className="flex items-center justify-between mb-2">

                      <span className="text-xs font-semibold text-muted">
                        #{request.id}
                      </span>

                      <span className="font-display font-extrabold text-brand-black">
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

                      <MapPin className="w-3.5 h-3.5" />

                      {request.pickup_address}
                      {' → '}
                      {request.drop_address}

                    </div>

                    <button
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

                ))}

              </div>

            </div>

          </>
        )}

      </div>
    </div>
  );
}