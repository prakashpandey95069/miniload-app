import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';

export default function LocationSearch({
  id,
  value,
  onChange,
  placeholder = 'Enter location',
  required = true,
  hasError = false,
  describedBy,
  onBlur,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    const query = value?.trim();

    if (!query || query.length < 3) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      try {
        setLoading(true);

        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?` +
            new URLSearchParams({
              q: query,
              format: 'jsonv2',
              addressdetails: '1',
              limit: '5',
              countrycodes: 'in',
            }),
          {
            headers: {
              Accept: 'application/json',
            },
          }
        );

        if (!response.ok) {
          throw new Error('Location search failed');
        }

        const data = await response.json();

        setSuggestions(data);
        setShowSuggestions(true);
      } catch (error) {
        console.error('Location search error:', error);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 500);

    return () => clearTimeout(debounceRef.current);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSelect = (place) => {
    const address = place.address || {};

    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      '';

    const selectedLocation = {
      address: place.display_name || '',
      city,
      state: address.state || '',
      pincode: address.postcode || '',
      latitude: Number(place.lat),
      longitude: Number(place.lon),
    };

    onChange(selectedLocation);

    setSuggestions([]);
    setShowSuggestions(false);
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <input
        id={id}
        type="text"
        required={required}
        aria-invalid={hasError ? 'true' : undefined}
        aria-describedby={describedBy || undefined}
        placeholder={placeholder}
        value={value || ''}
        onBlur={onBlur}
        onChange={(e) => {
          onChange({
            address: e.target.value,
            city: '',
            state: '',
            pincode: '',
            latitude: null,
            longitude: null,
          });

          setShowSuggestions(true);
        }}
        onFocus={() => {
          if (suggestions.length > 0) {
            setShowSuggestions(true);
          }
        }}
        className={`w-full bg-surface-alt rounded-xl px-4 py-3.5 pr-12 text-sm font-medium text-brand-black placeholder:text-muted/75 outline-none border transition ${
          hasError
            ? 'border-danger ring-2 ring-danger/15 focus:border-danger'
            : 'border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25'
        }`}
      />

      {loading && (
        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin text-muted" />
      )}

      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute z-[1000] left-0 right-0 top-full mt-2 bg-white rounded-xl shadow-xl border border-black/10 overflow-hidden">
          {suggestions.map((place) => {
            const address = place.address || {};

            const city =
              address.city ||
              address.town ||
              address.village ||
              '';

            const pincode = address.postcode || '';

            return (
              <button
                key={place.place_id}
                type="button"
                onClick={() => handleSelect(place)}
                className="w-full text-left px-4 py-3 hover:bg-surface-alt transition border-b border-black/5 last:border-b-0"
              >
                <div className="flex gap-3">
                  <MapPin className="w-5 h-5 shrink-0 mt-0.5 text-brand-yellow" />

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-brand-black truncate">
                      {city || place.display_name}
                    </p>

                    <p className="text-xs text-muted mt-0.5 line-clamp-2">
                      {place.display_name}
                    </p>

                    {pincode && (
                      <p className="text-xs font-medium text-muted mt-1">
                        PIN: {pincode}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {showSuggestions &&
        !loading &&
        value?.trim().length >= 3 &&
        suggestions.length === 0 && (
          <div className="absolute z-[1000] left-0 right-0 top-full mt-2 bg-white rounded-xl shadow-xl border border-black/10 px-4 py-4">
            <p className="text-sm text-muted">
              No locations found.
            </p>
          </div>
        )}
    </div>
  );
}