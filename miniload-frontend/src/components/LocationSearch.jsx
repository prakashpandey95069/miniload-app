import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Building2,
  Clock,
  Home,
  Loader2,
  Map as MapIcon,
  MapPin,
  Store,
  Warehouse,
  X,
} from 'lucide-react';
import { searchLocations } from '../services/locationService';
import { getSavedAddresses } from '../services/addressService';
import { getAccessToken } from '../services/sessionStore';
import MapPinPickerModal from './MapPinPickerModal';

const RECENT_STORAGE_KEY = 'miniload_recent_locations_v1';
const MAX_RECENT = 5;

const TAG_ICONS = {
  home: Home,
  shop: Store,
  warehouse: Warehouse,
  office: Building2,
  other: Bookmark,
};

const readRecentLocations = () => {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
};

const persistRecentLocation = (loc) => {
  if (!loc?.address || !Number.isFinite(Number(loc.latitude))) return;
  try {
    const prev = readRecentLocations().filter(
      (item) => item.address.toLowerCase() !== loc.address.toLowerCase()
    );
    const next = [
      {
        address: loc.address,
        city: loc.city || '',
        state: loc.state || '',
        pincode: loc.pincode || '',
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
      },
      ...prev,
    ].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
};

export default function LocationSearch({
  id,
  value,
  onChange,
  placeholder = 'Search town, area, landmark, or 6-digit PIN',
  required = true,
  hasError = false,
  describedBy,
  onBlur,
  enableMapPin = true,
  showSavedPlaces = true,
  initialPinLocation = null,
  rightInsetClass = '',
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [recentLocations, setRecentLocations] = useState(() => readRecentLocations());
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [searchError, setSearchError] = useState('');

  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);
  const abortRef = useRef(null);
  const suppressNextFetchRef = useRef(false);

  // Load saved addresses once if signed in
  useEffect(() => {
    if (!showSavedPlaces || !getAccessToken()) return undefined;
    let active = true;
    getSavedAddresses()
      .then((list) => {
        if (active) setSavedAddresses(list);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [showSavedPlaces]);

  // Listen for saved-address updates from elsewhere in the app
  useEffect(() => {
    if (!showSavedPlaces) return undefined;
    const handleRefreshSaved = () => {
      if (!getAccessToken()) return;
      getSavedAddresses()
        .then((list) => setSavedAddresses(list))
        .catch(() => {});
    };
    window.addEventListener('miniload-saved-addresses-updated', handleRefreshSaved);
    return () => {
      window.removeEventListener('miniload-saved-addresses-updated', handleRefreshSaved);
    };
  }, [showSavedPlaces]);

  // Debounced multi-provider backend search
  useEffect(() => {
    const query = String(value || '').trim();

    if (suppressNextFetchRef.current) {
      suppressNextFetchRef.current = false;
      return undefined;
    }

    if (query.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setSearchError('');
      setActiveIndex(-1);
      return undefined;
    }

    clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setSearchError('');

      try {
        const results = await searchLocations(query, {
          limit: 8,
          signal: controller.signal,
        });
        setSuggestions(results);
        setActiveIndex(-1);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
          setSearchError('Could not load suggestions. Try pinning on the map.');
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    }, 240);

    return () => {
      clearTimeout(debounceRef.current);
    };
  }, [value]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const commitLocation = useCallback(
    (loc) => {
      suppressNextFetchRef.current = true;
      onChange(loc);
      persistRecentLocation(loc);
      setRecentLocations(readRecentLocations());
      setSuggestions([]);
      setIsOpen(false);
      setActiveIndex(-1);
      setSearchError('');
    },
    [onChange]
  );

  const handleSelectSuggestion = (place) => {
    commitLocation({
      address: place.displayName || place.name || '',
      city: place.city || place.name || '',
      state: place.state || '',
      pincode: place.pincode || '',
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
    });
  };

  const handleSelectSaved = (addr) => {
    commitLocation({
      address: addr.address,
      city: addr.label || '',
      state: '',
      pincode: addr.pincode || '',
      latitude: Number(addr.latitude),
      longitude: Number(addr.longitude),
    });
  };

  const handleSelectRecent = (item) => {
    commitLocation(item);
  };

  const handleClear = () => {
    suppressNextFetchRef.current = true;
    onChange({
      address: '',
      city: '',
      state: '',
      pincode: '',
      latitude: null,
      longitude: null,
    });
    setSuggestions([]);
    setActiveIndex(-1);
    setSearchError('');
    setIsOpen(true);
  };

  const queryText = String(value || '').trim();
  const isSearchMode = queryText.length >= 2;

  const handleKeyDown = (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (!isSearchMode || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelectSuggestion(suggestions[activeIndex]);
    }
  };

  const hasDropdownContent =
    isOpen &&
    (isSearchMode ||
      (showSavedPlaces && savedAddresses.length > 0) ||
      recentLocations.length > 0 ||
      enableMapPin);

  // Compute right padding so clear/map/external GPS buttons never overlap text
  const inputPaddingRight = rightInsetClass
    ? rightInsetClass
    : enableMapPin
      ? 'pr-20'
      : 'pr-10';

  return (
    <div ref={wrapperRef} className="relative w-full">
      <input
        id={id}
        type="text"
        autoComplete="off"
        required={required}
        aria-invalid={hasError ? 'true' : undefined}
        aria-describedby={describedBy || undefined}
        aria-expanded={hasDropdownContent}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={value || ''}
        onBlur={onBlur}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          suppressNextFetchRef.current = false;
          onChange({
            address: e.target.value,
            city: '',
            state: '',
            pincode: '',
            latitude: null,
            longitude: null,
          });
          setIsOpen(true);
        }}
        onFocus={() => {
          setRecentLocations(readRecentLocations());
          setIsOpen(true);
        }}
        className={`w-full bg-surface-alt rounded-xl px-4 py-3.5 ${inputPaddingRight} text-sm font-medium text-brand-black placeholder:text-muted/75 outline-none border transition ${
          hasError
            ? 'border-danger ring-2 ring-danger/15 focus:border-danger'
            : 'border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25'
        }`}
      />

      {/* Right inline controls */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${
          rightInsetClass ? 'right-11' : 'right-2'
        }`}
      >
        {loading && (
          <Loader2 className="w-4 h-4 animate-spin text-muted mr-1" aria-hidden="true" />
        )}

        {!loading && value && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear location"
            title="Clear"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-brand-black hover:bg-black/5 dark:hover:bg-white/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {enableMapPin && (
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              setPinModalOpen(true);
            }}
            aria-label="Pin exact location on map"
            title="Pin on map"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-brand-black hover:bg-black/5 dark:hover:bg-white/10 transition"
          >
            <MapIcon className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {hasDropdownContent && (
        <div
          role="listbox"
          className="absolute z-[1050] left-0 right-0 top-full mt-2 bg-white dark:bg-[#14161D] rounded-2xl shadow-xl border border-black/10 dark:border-white/15 overflow-hidden max-h-[340px] overflow-y-auto"
        >
          {/* Active Search Suggestions */}
          {isSearchMode && suggestions.length > 0 && (
            <div>
              {suggestions.map((place, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={place.id || `${place.latitude}-${place.longitude}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectSuggestion(place)}
                    className={`w-full text-left px-4 py-3 transition border-b border-black/5 dark:border-white/8 last:border-b-0 ${
                      isActive
                        ? 'bg-brand-yellow/15'
                        : 'hover:bg-surface-alt'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-brand-yellow" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-brand-black truncate">
                          {place.name || place.city || place.displayName}
                        </p>
                        <p className="text-xs text-muted mt-0.5 line-clamp-2">
                          {place.displayName}
                        </p>
                        {(place.district || place.state || place.pincode) && (
                          <p className="text-[11px] font-medium text-muted mt-1 tabular-nums">
                            {[place.district, place.state, place.pincode ? `PIN ${place.pincode}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty / Error state in search mode */}
          {isSearchMode && !loading && suggestions.length === 0 && (
            <div className="px-4 py-3.5 text-xs text-muted border-b border-black/6 dark:border-white/10">
              {searchError || 'No exact town match found. Try a 6-digit PIN code or pin directly on the map below.'}
            </div>
          )}

          {/* Saved Places (shown when input empty/short) */}
          {!isSearchMode && showSavedPlaces && savedAddresses.length > 0 && (
            <div className="border-b border-black/6 dark:border-white/10">
              <p className="px-4 pt-3 pb-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-muted">
                Saved Places
              </p>
              {savedAddresses.slice(0, 4).map((addr) => {
                const TagIcon = TAG_ICONS[addr.tag] || Bookmark;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectSaved(addr)}
                    className="w-full text-left px-4 py-2.5 hover:bg-surface-alt transition flex items-start gap-3"
                  >
                    <span className="w-7 h-7 rounded-lg bg-brand-yellow/20 text-brand-black flex items-center justify-center shrink-0 mt-0.5">
                      <TagIcon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-display font-bold text-brand-black truncate">
                        {addr.label}
                        {addr.is_default ? ' · Default' : ''}
                      </p>
                      <p className="text-xs text-muted truncate mt-0.5">
                        {addr.address}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Recent Locations (shown when input empty/short) */}
          {!isSearchMode && recentLocations.length > 0 && (
            <div className="border-b border-black/6 dark:border-white/10">
              <p className="px-4 pt-3 pb-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-muted">
                Recent
              </p>
              {recentLocations.slice(0, 3).map((item, idx) => (
                <button
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectRecent(item)}
                  className="w-full text-left px-4 py-2.5 hover:bg-surface-alt transition flex items-start gap-3"
                >
                  <Clock className="w-4 h-4 text-muted shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-brand-black line-clamp-1">
                      {item.address}
                    </p>
                    {item.pincode && (
                      <p className="text-[11px] text-muted mt-0.5 tabular-nums">
                        PIN {item.pincode}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Persistent Pin on Map CTA */}
          {enableMapPin && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setIsOpen(false);
                setPinModalOpen(true);
              }}
              className="w-full text-left px-4 py-3 bg-surface-alt/70 hover:bg-brand-yellow/20 transition flex items-center gap-3 text-xs font-display font-bold text-brand-black"
            >
              <span className="w-7 h-7 rounded-lg bg-brand-black text-brand-yellow flex items-center justify-center shrink-0">
                <MapIcon className="w-3.5 h-3.5" />
              </span>
              <span>Pin exact location on map (works for any town or village)</span>
            </button>
          )}
        </div>
      )}

      {enableMapPin && (
        <MapPinPickerModal
          isOpen={pinModalOpen}
          onClose={() => setPinModalOpen(false)}
          onConfirm={(loc) => commitLocation(loc)}
          initialLocation={initialPinLocation}
        />
      )}
    </div>
  );
}