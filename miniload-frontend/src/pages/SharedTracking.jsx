import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapContainer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import LeafletMapStyleControl from '../components/LeafletMapStyleControl';
import { getSharedBooking } from '../services/bookingService';

const driverIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width: 40px;
      height: 40px;
      background: #FFC900;
      border: 3px solid #15140F;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.3);
    ">🚚</div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});

const createStopIcon = (num) =>
  L.divIcon({
    className: '',
    html: `
      <div style="
        width: 28px;
        height: 28px;
        background: #FFC900;
        color: #15140F;
        border: 2px solid #15140F;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 12px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.25);
      ">${num}</div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

const STATUS_META = {
  pending: { label: 'Assigning Verified Driver', tone: 'text-amber-600' },
  accepted: { label: 'Driver En Route to Pickup', tone: 'text-brand-black' },
  picked_up: { label: 'Cargo In Transit', tone: 'text-success' },
  delivered: { label: 'Delivered', tone: 'text-success' },
  cancelled: { label: 'Trip Cancelled', tone: 'text-danger' },
};

function FitSharedBounds({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    map.fitBounds(L.latLngBounds(points), {
      padding: [36, 36],
      maxZoom: 15,
    });
  }, [points, map]);

  return null;
}

export default function SharedTracking() {
  const { token } = useParams();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const loadSharedTrip = useCallback(
    async (silent = false) => {
      if (!token) {
        setError('Invalid shared tracking link.');
        setLoading(false);
        return;
      }

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const data = await getSharedBooking(token);
        setTrip(data?.trip || null);
        setError('');
        setLastSyncedAt(new Date());
      } catch (err) {
        setError(err.message || 'This shared tracking link is unavailable or was revoked.');
        if (!silent) setTrip(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadSharedTrip(false);
  }, [loadSharedTrip]);

  // Poll every 10 seconds while trip is active
  useEffect(() => {
    if (!trip || trip.status === 'delivered' || trip.status === 'cancelled') {
      return undefined;
    }
    const timer = setInterval(() => {
      loadSharedTrip(true);
    }, 10000);
    return () => clearInterval(timer);
  }, [trip, loadSharedTrip]);

  const mapPoints = useMemo(() => {
    if (!trip) return [];
    const pts = [];
    if (Number.isFinite(trip.pickupLat) && Number.isFinite(trip.pickupLng)) {
      pts.push([trip.pickupLat, trip.pickupLng]);
    }
    if (Array.isArray(trip.stops)) {
      trip.stops.forEach((s) => {
        if (Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))) {
          pts.push([Number(s.lat), Number(s.lng)]);
        }
      });
    }
    if (Number.isFinite(trip.dropLat) && Number.isFinite(trip.dropLng)) {
      pts.push([trip.dropLat, trip.dropLng]);
    }
    if (
      trip.driver &&
      Number.isFinite(trip.driver.latitude) &&
      Number.isFinite(trip.driver.longitude)
    ) {
      pts.push([trip.driver.latitude, trip.driver.longitude]);
    }
    return pts;
  }, [trip]);

  const routeLine = useMemo(() => {
    if (!trip) return [];
    const line = [];
    if (Number.isFinite(trip.pickupLat) && Number.isFinite(trip.pickupLng)) {
      line.push([trip.pickupLat, trip.pickupLng]);
    }
    if (Array.isArray(trip.stops)) {
      trip.stops.forEach((s) => {
        if (Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))) {
          line.push([Number(s.lat), Number(s.lng)]);
        }
      });
    }
    if (Number.isFinite(trip.dropLat) && Number.isFinite(trip.dropLng)) {
      line.push([trip.dropLat, trip.dropLng]);
    }
    return line;
  }, [trip]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-black mx-auto" />
          <p className="text-sm text-muted">Loading live shipment status...</p>
        </div>
      </div>
    );
  }

  if (error && !trip) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-black/8 p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-danger mx-auto" />
          <h1 className="font-display font-bold text-xl text-brand-black">
            Link Unavailable
          </h1>
          <p className="text-sm text-muted">{error}</p>
          <Link
            to="/"
            className="inline-flex items-center justify-center bg-brand-yellow text-[#15140F] font-display font-bold text-sm px-5 py-3 rounded-2xl"
          >
            Go to MiniLoad Home
          </Link>
        </div>
      </div>
    );
  }

  const statusMeta = STATUS_META[trip.status] || {
    label: trip.status,
    tone: 'text-brand-black',
  };

  const center =
    mapPoints[0] || [25.3176, 82.9739];

  return (
    <div className="min-h-screen bg-surface font-body pb-16">
      {/* Header */}
      <div className="bg-brand-black px-6 pt-6 pb-10">
        <div className="max-w-2xl mx-auto flex items-start justify-between gap-4">
          <div>
            <p className="text-brand-yellow font-display font-semibold text-xs tracking-wide uppercase">
              MiniLoad Live Shipment Share
            </p>
            <h1 className="text-white font-display font-extrabold text-2xl mt-1">
              Trip #{trip.id}
            </h1>
            <p className="text-white/70 text-xs mt-1">
              {trip.vehicleLabel} · {trip.goodsCategory}
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadSharedTrip(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 text-white text-xs font-display font-bold px-3.5 py-2.5 rounded-xl transition shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 -mt-5 space-y-4 relative z-10">
        {trip.sosActive && (
          <div className="bg-danger/10 border border-danger/30 rounded-2xl p-4 flex items-start gap-3 text-danger">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-display font-bold text-sm">
                Safety SOS Alert Active on This Trip
              </p>
              <p className="text-xs mt-0.5">
                MiniLoad safety support has been notified. If this is an emergency, dial 112.
              </p>
            </div>
          </div>
        )}

        {/* Status Card */}
        <div className="bg-white rounded-3xl border border-black/8 p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-muted">Current Status</p>
            <p className={`font-display font-extrabold text-lg mt-0.5 ${statusMeta.tone}`}>
              {statusMeta.label}
            </p>
            {lastSyncedAt && (
              <p className="text-[11px] text-muted mt-1 tabular-nums">
                Updated {lastSyncedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </p>
            )}
          </div>

          {trip.status === 'delivered' ? (
            <CheckCircle2 className="w-8 h-8 text-success shrink-0" />
          ) : (
            <div className="flex items-center gap-1.5 text-success text-xs font-bold shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse" />
              LIVE
            </div>
          )}
        </div>

        {/* Live Map */}
        <div className="bg-white rounded-3xl border border-black/8 overflow-hidden">
          <div className="h-[340px] w-full relative z-0 isolate">
            <MapContainer
              center={center}
              zoom={13}
              scrollWheelZoom={true}
              className="h-full w-full"
            >
              <LeafletMapStyleControl />
              <FitSharedBounds points={mapPoints} />

              {Number.isFinite(trip.pickupLat) && Number.isFinite(trip.pickupLng) && (
                <Marker position={[trip.pickupLat, trip.pickupLng]}>
                  <Popup>
                    <strong>Pickup</strong>
                    <br />
                    {trip.pickupAddress}
                  </Popup>
                </Marker>
              )}

              {Array.isArray(trip.stops) &&
                trip.stops.map((stop, idx) => (
                  <Marker
                    key={`shared-stop-${idx}`}
                    position={[Number(stop.lat), Number(stop.lng)]}
                    icon={createStopIcon(idx + 1)}
                  >
                    <Popup>
                      <strong>Stop {idx + 1}</strong>
                      <br />
                      {stop.address}
                    </Popup>
                  </Marker>
                ))}

              {Number.isFinite(trip.dropLat) && Number.isFinite(trip.dropLng) && (
                <Marker position={[trip.dropLat, trip.dropLng]}>
                  <Popup>
                    <strong>Destination</strong>
                    <br />
                    {trip.dropAddress}
                  </Popup>
                </Marker>
              )}

              {trip.driver &&
                Number.isFinite(trip.driver.latitude) &&
                Number.isFinite(trip.driver.longitude) && (
                  <Marker
                    position={[trip.driver.latitude, trip.driver.longitude]}
                    icon={driverIcon}
                  >
                    <Popup>
                      <strong>{trip.driver.firstName}</strong>
                      <br />
                      {trip.driver.vehicleLabel}
                      {trip.driver.vehicleNumber ? ` (${trip.driver.vehicleNumber})` : ''}
                    </Popup>
                  </Marker>
                )}

              {routeLine.length >= 2 && (
                <Polyline
                  positions={routeLine}
                  pathOptions={{
                    color: '#FFC900',
                    weight: 5,
                    opacity: 0.85,
                    dashArray: trip.status === 'picked_up' ? undefined : '8 6',
                  }}
                />
              )}
            </MapContainer>
          </div>
        </div>

        {/* Route Details */}
        <div className="bg-white rounded-3xl border border-black/8 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-full bg-brand-yellow text-[#15140F] flex items-center justify-center shrink-0 mt-0.5">
              <MapPin className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted">Pickup</p>
              <p className="text-sm font-semibold text-brand-black">
                {trip.pickupAddress}
              </p>
            </div>
          </div>

          {Array.isArray(trip.stops) &&
            trip.stops.map((stop, idx) => (
              <div key={`shared-route-stop-${idx}`} className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-brand-yellow/25 border border-brand-yellow text-brand-black font-display font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-muted">Stop {idx + 1}</p>
                  <p className="text-sm font-semibold text-brand-black">
                    {stop.address}
                  </p>
                </div>
              </div>
            ))}

          <div className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-full bg-brand-black text-white flex items-center justify-center shrink-0 mt-0.5">
              <Truck className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted">Drop-off</p>
              <p className="text-sm font-semibold text-brand-black">
                {trip.dropAddress}
              </p>
            </div>
          </div>

          {trip.scheduledAt && (
            <div className="pt-3 border-t border-black/6 flex items-center gap-2 text-xs font-semibold text-brand-black">
              <CalendarClock className="w-4 h-4 text-brand-yellow shrink-0" />
              <span>
                Scheduled Pickup:{' '}
                {new Date(trip.scheduledAt).toLocaleString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          )}
        </div>

        {/* Driver Public Info (PII-free) */}
        {trip.driver && (
          <div className="bg-white rounded-3xl border border-black/8 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-brand-yellow text-[#15140F] font-display font-bold flex items-center justify-center shrink-0">
                {trip.driver.firstName?.charAt(0)?.toUpperCase() || 'D'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-display font-bold text-sm text-brand-black truncate">
                    {trip.driver.firstName}
                  </p>
                  {trip.driver.isVerified && (
                    <ShieldCheck className="w-4 h-4 text-success shrink-0" />
                  )}
                </div>
                <p className="text-xs text-muted">
                  {trip.driver.vehicleLabel}
                  {trip.driver.vehicleNumber ? ` · ${trip.driver.vehicleNumber}` : ''}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-muted shrink-0">
              Read-only view
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
