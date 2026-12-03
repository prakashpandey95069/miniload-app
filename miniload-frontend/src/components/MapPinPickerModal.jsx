import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Crosshair,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import LeafletMapStyleControl from './LeafletMapStyleControl';
import { reverseGeocode, searchLocations } from '../services/locationService';

const DEFAULT_INDIA_CENTER = { lat: 25.3176, lng: 82.9739 }; // Central North India (Varanasi)

const pinIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width: 38px;
      height: 38px;
      background: #15140F;
      border: 3px solid #FFC900;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 16px rgba(0,0,0,0.32);
    ">
      <div style="
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #FFC900;
        transform: rotate(45deg);
      "></div>
    </div>
  `,
  iconSize: [38, 38],
  iconAnchor: [19, 38],
});

function MapInteractionHandler({ position, onPick }) {
  const map = useMap();

  useEffect(() => {
    if (position && Number.isFinite(position.lat) && Number.isFinite(position.lng)) {
      map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 14), {
        duration: 0.45,
      });
    }
  }, [position?.lat, position?.lng, map]);

  useMapEvents({
    click(e) {
      onPick({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });

  return null;
}

export default function MapPinPickerModal({
  isOpen,
  onClose,
  onConfirm,
  initialLocation = null,
  title = 'Pin Exact Location on Map',
}) {
  const [pinPos, setPinPos] = useState(() => {
    const lat = Number(initialLocation?.latitude);
    const lng = Number(initialLocation?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
    return DEFAULT_INDIA_CENTER;
  });

  const [resolved, setResolved] = useState(null);
  const [resolving, setResolving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [quickQuery, setQuickQuery] = useState('');
  const [quickResults, setQuickResults] = useState([]);
  const [quickSearching, setQuickSearching] = useState(false);

  const reverseAbortRef = useRef(null);

  const fetchAddressForPin = useCallback(async (lat, lng) => {
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setResolving(true);
    try {
      const loc = await reverseGeocode(lat, lng, { signal: controller.signal });
      if (loc) {
        setResolved(loc);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setResolved({
          name: 'Pinned Location',
          displayName: `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          city: '',
          state: '',
          pincode: '',
          latitude: lat,
          longitude: lng,
        });
      }
    } finally {
      if (reverseAbortRef.current === controller) {
        setResolving(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;

    const lat = Number(initialLocation?.latitude);
    const lng = Number(initialLocation?.longitude);
    const startPos =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : DEFAULT_INDIA_CENTER;

    setPinPos(startPos);
    setGpsError('');
    setQuickQuery('');
    setQuickResults([]);
    fetchAddressForPin(startPos.lat, startPos.lng);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort();
      }
    };
  }, [isOpen, initialLocation?.latitude, initialLocation?.longitude, fetchAddressForPin, onClose]);

  const handlePinChange = useCallback(
    (nextPos) => {
      setPinPos(nextPos);
      setGpsError('');
      fetchAddressForPin(nextPos.lat, nextPos.lng);
    },
    [fetchAddressForPin]
  );

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsError('GPS is not supported on this device.');
      return;
    }
    setGpsLoading(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        handlePinChange({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setGpsLoading(false);
        setGpsError('Could not access GPS. Tap anywhere on the map to place the pin.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleQuickJumpSearch = async (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const q = quickQuery.trim();
    if (q.length < 2) return;
    setQuickSearching(true);
    try {
      const hits = await searchLocations(q, { limit: 5 });
      setQuickResults(hits);
      if (hits.length === 1) {
        handlePinChange({ lat: hits[0].latitude, lng: hits[0].longitude });
        setQuickResults([]);
      }
    } catch {
      setQuickResults([]);
    } finally {
      setQuickSearching(false);
    }
  };

  const handleConfirm = () => {
    const finalAddress =
      resolved?.displayName ||
      `Pinned Location (${pinPos.lat.toFixed(5)}, ${pinPos.lng.toFixed(5)})`;

    onConfirm({
      address: finalAddress,
      city: resolved?.city || resolved?.name || '',
      state: resolved?.state || '',
      pincode: resolved?.pincode || '',
      latitude: pinPos.lat,
      longitude: pinPos.lng,
    });
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[1300] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl bg-white dark:bg-[#14161D] rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/15 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-brand-black truncate">
              {title}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Tap anywhere or drag the pin to your exact shop, warehouse, or village gate
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="w-10 h-10 rounded-xl bg-surface-alt flex items-center justify-center text-brand-black hover:bg-black/10 dark:hover:bg-white/10 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick town jump bar (uses div instead of nested form) */}
        <div className="px-4 py-2.5 bg-surface-alt/70 border-b border-black/6 dark:border-white/10 relative z-20">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleQuickJumpSearch();
                  }
                }}
                placeholder="Jump map to any town, district, or 6-digit PIN..."
                className="w-full bg-white dark:bg-[#1A1D26] rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-brand-black placeholder:text-muted/75 border border-black/10 dark:border-white/10 outline-none focus:border-brand-yellow"
              />
            </div>
            <button
              type="button"
              onClick={handleQuickJumpSearch}
              disabled={quickSearching || quickQuery.trim().length < 2}
              className="px-3.5 py-2 rounded-xl bg-brand-black text-white text-xs font-display font-bold disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {quickSearching ? 'Finding...' : 'Go'}
            </button>
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={gpsLoading}
              title="Center on my current GPS"
              aria-label="Center on my current GPS"
              className="w-9 h-9 rounded-xl bg-white dark:bg-[#1A1D26] border border-black/10 dark:border-white/10 flex items-center justify-center text-brand-black hover:border-brand-yellow transition shrink-0"
            >
              {gpsLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
            </button>
          </div>

          {quickResults.length > 0 && (
            <div className="mt-2 bg-white dark:bg-[#1A1D26] rounded-xl border border-black/10 dark:border-white/15 overflow-hidden max-h-44 overflow-y-auto">
              {quickResults.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => {
                    handlePinChange({ lat: hit.latitude, lng: hit.longitude });
                    setQuickResults([]);
                    setQuickQuery(hit.name);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-surface-alt border-b border-black/5 dark:border-white/8 last:border-b-0 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-brand-yellow shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-black truncate">
                      {hit.name}
                    </p>
                    <p className="text-[11px] text-muted truncate">
                      {hit.displayName}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {gpsError && (
            <p className="text-[11px] text-danger mt-1.5">{gpsError}</p>
          )}
        </div>

        {/* Interactive Leaflet Map */}
        <div className="h-[320px] sm:h-[360px] w-full relative z-0 isolate">
          <MapContainer
            center={[pinPos.lat, pinPos.lng]}
            zoom={13}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <LeafletMapStyleControl />
            <MapInteractionHandler position={pinPos} onPick={handlePinChange} />
            <Marker
              position={[pinPos.lat, pinPos.lng]}
              icon={pinIcon}
              draggable={true}
              eventHandlers={{
                dragend(e) {
                  const ll = e.target.getLatLng();
                  handlePinChange({
                    lat: Number(ll.lat.toFixed(6)),
                    lng: Number(ll.lng.toFixed(6)),
                  });
                },
              }}
            />
          </MapContainer>
        </div>

        {/* Selected Address Preview & Confirm */}
        <div className="px-5 py-4 border-t border-black/8 dark:border-white/10 space-y-3 bg-white dark:bg-[#14161D]">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-yellow/25 text-brand-black flex items-center justify-center shrink-0 mt-0.5">
              {resolving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MapPin className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-display font-bold text-brand-black">
                {resolving
                  ? 'Identifying address...'
                  : resolved?.name || 'Pinned Location'}
              </p>
              <p className="text-xs text-muted mt-0.5 line-clamp-2">
                {resolved?.displayName ||
                  `${pinPos.lat.toFixed(5)}, ${pinPos.lng.toFixed(5)}`}
              </p>
              <p className="text-[11px] text-muted mt-1 tabular-nums">
                {pinPos.lat.toFixed(5)}, {pinPos.lng.toFixed(5)}
                {resolved?.pincode ? ` · PIN ${resolved.pincode}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={resolving}
            className="w-full min-h-[46px] bg-brand-yellow hover:brightness-95 disabled:opacity-55 text-[#15140F] font-display font-bold text-sm rounded-2xl flex items-center justify-center gap-2 transition"
          >
            <Check className="w-4 h-4" />
            Confirm This Pin Location
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
