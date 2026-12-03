import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bike,
  BookmarkPlus,
  CalendarClock,
  CheckCircle2,
  Crosshair,
  Loader2,
  Package,
  Plus,
  Truck,
  X,
  Zap,
} from "lucide-react";

import LocationSearch from "./LocationSearch";
import { reverseGeocode } from "../services/locationService";
import { createSavedAddress } from "../services/addressService";
import { getAccessToken } from "../services/sessionStore";

const MAX_STOPS = 3;

const VEHICLE_OPTIONS = [
  {
    type: "e_rickshaw",
    name: "E-Rickshaw Loader",
    capacity: "Up to 300 kg",
    startingFare: 150,
    defaultWeight: 150,
    note: "Best for cartons & small shop loads",
    image: "/images/vehicle-erickshaw.jpg",
    icon: Bike,
  },
  {
    type: "tata_ace",
    name: "Tata Ace (Chota Hathi)",
    capacity: "Up to 750 kg",
    startingFare: 250,
    defaultWeight: 400,
    note: "Ideal for furniture & appliances",
    image: "/images/vehicle-tata-ace.jpg",
    icon: Package,
  },
  {
    type: "pickup_8ft",
    name: "Pickup 8ft Truck",
    capacity: "Up to 1,200 kg",
    startingFare: 400,
    defaultWeight: 800,
    note: "Built for bulky & commercial cargo",
    image: "/images/vehicle-pickup-8ft.jpg",
    icon: Truck,
  },
];

const hasValidCoordinates = (loc) => {
  if (!loc) return false;
  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};

const areSameLocation = (pickupLoc, dropLoc, pickupText, dropText) => {
  if (hasValidCoordinates(pickupLoc) && hasValidCoordinates(dropLoc)) {
    const latDiff = Math.abs(Number(pickupLoc.latitude) - Number(dropLoc.latitude));
    const lngDiff = Math.abs(Number(pickupLoc.longitude) - Number(dropLoc.longitude));
    if (latDiff < 0.0001 && lngDiff < 0.0001) {
      return true;
    }
  }
  const a = pickupText.trim().toLowerCase();
  const b = dropText.trim().toLowerCase();
  return Boolean(a && b && a === b);
};

const toDatetimeLocalValue = (dateObj) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}`;
};

export default function QuickBook({
  initialPickup = "",
  initialPickupLocation = null,
  onBookingSubmit,
}) {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const prefillPickup = routerLocation.state?.prefillPickup || null;

  const [pickup, setPickup] = useState(prefillPickup?.address || initialPickup);
  const [pickupLocation, setPickupLocation] = useState(
    prefillPickup || initialPickupLocation
  );

  const [drop, setDrop] = useState("");
  const [dropLocation, setDropLocation] = useState(null);

  // Up to 3 intermediate stops: { id, address, location }
  const [stops, setStops] = useState([]);

  // Book Now vs Scheduled Pickup
  const [bookingMode, setBookingMode] = useState("now"); // 'now' | 'schedule'
  const [scheduledLocal, setScheduledLocal] = useState(() => {
    const dt = new Date(Date.now() + 60 * 60 * 1000);
    dt.setMinutes(Math.ceil(dt.getMinutes() / 15) * 15, 0, 0);
    return toDatetimeLocalValue(dt);
  });

  const [vehicleType, setVehicleType] = useState("");
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const [locationLoading, setLocationLoading] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState("");

  // Quick-save address popover state
  const [quickSaveTarget, setQuickSaveTarget] = useState(null); // 'pickup' | 'drop' | null
  const [quickSaveLabel, setQuickSaveLabel] = useState("");
  const [quickSaveTag, setQuickSaveTag] = useState("shop");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickSaveFeedback, setQuickSaveFeedback] = useState("");

  const isSignedIn = Boolean(getAccessToken());

  const { minScheduleValue, maxScheduleValue } = useMemo(() => {
    const minDt = new Date(Date.now() + 20 * 60 * 1000);
    const maxDt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return {
      minScheduleValue: toDatetimeLocalValue(minDt),
      maxScheduleValue: toDatetimeLocalValue(maxDt),
    };
  }, []);

  useEffect(() => {
    if (prefillPickup?.address && hasValidCoordinates(prefillPickup)) {
      setPickup(prefillPickup.address);
      setPickupLocation(prefillPickup);
      return;
    }
    if (initialPickup && !pickup && initialPickupLocation) {
      setPickup(initialPickup);
      setPickupLocation(initialPickupLocation);
    }
  }, [initialPickup, initialPickupLocation, prefillPickup, pickup]);

  const validateForm = (state) => {
    const nextErrors = {};

    if (!state.pickup.trim()) {
      nextErrors.pickup = "Please enter a pickup location.";
    } else if (!hasValidCoordinates(state.pickupLocation)) {
      nextErrors.pickup =
        "Select a pickup address from suggestions, use GPS, or pin on the map.";
    }

    if (Array.isArray(state.stops)) {
      state.stops.forEach((s, idx) => {
        if (!s.address.trim() || !hasValidCoordinates(s.location)) {
          nextErrors[`stop_${idx}`] =
            `Select Stop #${idx + 1} from suggestions or pin it on the map.`;
        }
      });
    }

    if (!state.drop.trim()) {
      nextErrors.drop = "Please enter a drop-off location.";
    } else if (!hasValidCoordinates(state.dropLocation)) {
      nextErrors.drop =
        "Select a drop-off address from suggestions or pin on the map.";
    } else if (
      !nextErrors.pickup &&
      areSameLocation(
        state.pickupLocation,
        state.dropLocation,
        state.pickup,
        state.drop
      )
    ) {
      nextErrors.drop = "Drop-off location must be different from pickup location.";
    }

    if (state.bookingMode === "schedule") {
      if (!state.scheduledLocal) {
        nextErrors.scheduledAt = "Choose a pickup date and time.";
      } else {
        const chosenMs = new Date(state.scheduledLocal).getTime();
        const minMs = Date.now() + 15 * 60 * 1000;
        const maxMs = Date.now() + 7 * 24 * 60 * 60 * 1000 + 5 * 60 * 1000;
        if (Number.isNaN(chosenMs) || chosenMs < minMs) {
          nextErrors.scheduledAt =
            "Scheduled pickup must be at least 20 minutes from now.";
        } else if (chosenMs > maxMs) {
          nextErrors.scheduledAt =
            "Scheduled pickup can be booked up to 7 days ahead.";
        }
      }
    }

    if (!state.vehicleType) {
      nextErrors.vehicleType = "Please choose a vehicle type to continue.";
    }

    return nextErrors;
  };

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const updated = { ...prev };
      delete updated[field];
      return updated;
    });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGpsFeedback("Geolocation is not supported by your browser.");
      return;
    }

    setLocationLoading(true);
    setGpsFeedback("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
          const resolved = await reverseGeocode(latitude, longitude);
          const resolvedAddress =
            resolved?.displayName ||
            `Current Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;

          setPickup(resolvedAddress);
          setPickupLocation({
            address: resolvedAddress,
            city: resolved?.city || resolved?.name || "",
            state: resolved?.state || "",
            pincode: resolved?.pincode || "",
            latitude,
            longitude,
          });
          clearFieldError("pickup");
        } catch {
          setGpsFeedback(
            "Could not identify street address. Tap the map icon to place your pin."
          );
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        setLocationLoading(false);
        if (error?.code === error?.PERMISSION_DENIED) {
          setGpsFeedback(
            "Location permission denied. Search your town/PIN or pin on the map."
          );
        } else if (error?.code === error?.TIMEOUT) {
          setGpsFeedback("Location request timed out. Please try again.");
        } else {
          setGpsFeedback("Unable to detect GPS. Search your town or pin on the map.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSwapLocations = () => {
    setPickup(drop);
    setPickupLocation(dropLocation);
    setDrop(pickup);
    setDropLocation(pickupLocation);
    setGpsFeedback("");
    if (submitted) {
      setErrors(
        validateForm({
          pickup: drop,
          pickupLocation: dropLocation,
          drop: pickup,
          dropLocation: pickupLocation,
          stops,
          bookingMode,
          scheduledLocal,
          vehicleType,
        })
      );
    }
  };

  const handleAddStop = () => {
    if (stops.length >= MAX_STOPS) return;
    setStops((prev) => [
      ...prev,
      {
        id: `stop-${Date.now()}-${prev.length}`,
        address: "",
        location: null,
      },
    ]);
  };

  const handleUpdateStop = (idx, loc) => {
    setStops((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, address: loc.address, location: loc } : item
      )
    );
    if (hasValidCoordinates(loc)) {
      clearFieldError(`stop_${idx}`);
    }
  };

  const handleRemoveStop = (idx) => {
    setStops((prev) => prev.filter((_, i) => i !== idx));
    clearFieldError(`stop_${idx}`);
  };

  const handleMoveStop = (idx, direction) => {
    const target = idx + direction;
    if (target < 0 || target >= stops.length) return;
    setStops((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleQuickSaveSubmit = async (e) => {
    e.preventDefault();
    const loc = quickSaveTarget === "pickup" ? pickupLocation : dropLocation;
    const addr = quickSaveTarget === "pickup" ? pickup : drop;
    if (!quickSaveLabel.trim() || !hasValidCoordinates(loc)) return;

    setQuickSaving(true);
    setQuickSaveFeedback("");
    try {
      await createSavedAddress({
        label: quickSaveLabel.trim(),
        tag: quickSaveTag,
        address: addr.trim(),
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
        pincode: loc.pincode || null,
      });
      window.dispatchEvent(new Event("miniload-saved-addresses-updated"));
      setQuickSaveFeedback(`Saved "${quickSaveLabel.trim()}" to your places.`);
      setQuickSaveTarget(null);
      setQuickSaveLabel("");
    } catch (err) {
      setQuickSaveFeedback(err.message || "Could not save place.");
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);

    const validationErrors = validateForm({
      pickup,
      pickupLocation,
      drop,
      dropLocation,
      stops,
      bookingMode,
      scheduledLocal,
      vehicleType,
    });

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      const firstErrorField = [
        "pickup",
        "stop_0",
        "stop_1",
        "stop_2",
        "drop",
        "scheduledAt",
        "vehicleType",
      ].find((key) => validationErrors[key]);
      if (firstErrorField === "pickup") {
        document.getElementById("quickbook-pickup")?.focus();
      } else if (firstErrorField === "drop") {
        document.getElementById("quickbook-drop")?.focus();
      } else if (firstErrorField?.startsWith("stop_")) {
        const stopIdx = firstErrorField.split("_")[1];
        document.getElementById(`quickbook-stop-${stopIdx}`)?.focus();
      }
      return;
    }

    const chosenVehicle = VEHICLE_OPTIONS.find((v) => v.type === vehicleType);

    const normalizedStops = stops.map((s) => ({
      address: s.address.trim(),
      lat: Number(s.location.latitude),
      lng: Number(s.location.longitude),
    }));

    const scheduledAtIso =
      bookingMode === "schedule" && scheduledLocal
        ? new Date(scheduledLocal).toISOString()
        : null;

    const bookingDetails = {
      pickup: pickup.trim(),
      pickupLocation,
      drop: drop.trim(),
      dropLocation,
      stops: normalizedStops,
      scheduledAt: scheduledAtIso,
      vehicleType: chosenVehicle.type,
      goodsCategory: "General Goods",
      approxWeight: chosenVehicle.defaultWeight,
      isFragile: false,
    };

    if (typeof onBookingSubmit === "function") {
      onBookingSubmit(bookingDetails);
      return;
    }

    navigate("/booking", {
      state: { bookingDetails },
    });
  };

  const selectedVehicleObj = VEHICLE_OPTIONS.find(
    (v) => v.type === vehicleType
  );

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Quick Book delivery form"
      className="space-y-5"
    >
      {/* Timing Mode Toggle: Book Now vs Schedule Pickup */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Pickup timing"
          className="inline-flex items-center p-1 bg-surface-alt rounded-xl border border-black/6 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={bookingMode === "now"}
            onClick={() => {
              setBookingMode("now");
              clearFieldError("scheduledAt");
            }}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap ${
              bookingMode === "now"
                ? "bg-brand-black text-white"
                : "text-muted hover:text-brand-black"
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-brand-yellow" />
            Book Now
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bookingMode === "schedule"}
            onClick={() => setBookingMode("schedule")}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-display font-bold transition whitespace-nowrap ${
              bookingMode === "schedule"
                ? "bg-brand-black text-white"
                : "text-muted hover:text-brand-black"
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-brand-yellow" />
            Schedule Pickup
          </button>
        </div>

        <button
          type="button"
          onClick={handleSwapLocations}
          disabled={!pickup && !drop}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 rounded-md px-2 py-1 self-end sm:self-auto"
        >
          <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
          Swap Pickup/Drop
        </button>
      </div>

      {/* Scheduled Pickup Picker */}
      {bookingMode === "schedule" && (
        <div className="bg-surface-alt/80 rounded-2xl border border-black/8 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="quickbook-scheduled-at"
              className="text-xs font-display font-bold text-brand-black flex items-center gap-1.5"
            >
              <CalendarClock className="w-4 h-4 text-brand-black" />
              Scheduled Pickup Date &amp; Time
            </label>
            <span className="text-[11px] text-muted">20 min – 7 days ahead</span>
          </div>
          <input
            id="quickbook-scheduled-at"
            type="datetime-local"
            min={minScheduleValue}
            max={maxScheduleValue}
            value={scheduledLocal}
            onChange={(e) => {
              setScheduledLocal(e.target.value);
              clearFieldError("scheduledAt");
            }}
            className="w-full bg-white rounded-xl px-3.5 py-2.5 text-sm font-semibold text-brand-black border border-black/10 outline-none focus:border-brand-yellow tabular-nums"
          />
          {errors.scheduledAt && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-danger">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.scheduledAt}</span>
            </p>
          )}
        </div>
      )}

      {/* Route Inputs */}
      <div>
        <div className="relative space-y-3">
          {/* Vertical route connector */}
          <div
            aria-hidden="true"
            className="absolute left-[11px] top-7 bottom-7 w-[2px] border-l-2 border-dashed border-brand-yellow pointer-events-none"
          />

          {/* Pickup field */}
          <div>
            <label htmlFor="quickbook-pickup" className="sr-only">
              Pickup location
            </label>
            <div className="flex items-center gap-3 relative">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-brand-black flex items-center justify-center shrink-0 z-10"
              >
                <span className="w-2 h-2 rounded-full bg-brand-yellow" />
              </span>

              <div className="flex-1 relative">
                <LocationSearch
                  id="quickbook-pickup"
                  required={false}
                  value={pickup}
                  placeholder="Pickup town, area, landmark, or PIN"
                  hasError={Boolean(errors.pickup)}
                  describedBy={
                    errors.pickup ? "quickbook-pickup-error" : undefined
                  }
                  initialPinLocation={pickupLocation}
                  rightInsetClass="pr-28"
                  onChange={(location) => {
                    setPickup(location.address);
                    setPickupLocation(location);
                    setGpsFeedback("");
                    setQuickSaveFeedback("");
                    if (hasValidCoordinates(location)) {
                      clearFieldError("pickup");
                      clearFieldError("drop");
                    } else if (submitted) {
                      setErrors((prev) => ({
                        ...prev,
                        pickup: location.address.trim()
                          ? "Select a pickup address from suggestions, use GPS, or pin on the map."
                          : "Please enter a pickup location.",
                      }));
                    }
                  }}
                />

                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locationLoading}
                  title="Use current GPS location"
                  aria-label="Use current GPS location for pickup"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-brand-black hover:bg-black/5 dark:hover:bg-white/10 transition z-10 focus-visible:outline-2 focus-visible:outline-brand-yellow"
                >
                  {locationLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Crosshair className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {errors.pickup && (
              <p
                id="quickbook-pickup-error"
                role="alert"
                className="mt-1.5 ml-9 flex items-center gap-1.5 text-xs font-medium text-danger"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.pickup}</span>
              </p>
            )}

            {!errors.pickup && gpsFeedback && (
              <p className="mt-1.5 ml-9 text-xs text-muted">{gpsFeedback}</p>
            )}

            {isSignedIn && hasValidCoordinates(pickupLocation) && quickSaveTarget !== "pickup" && (
              <div className="mt-1 ml-9">
                <button
                  type="button"
                  onClick={() => {
                    setQuickSaveTarget("pickup");
                    setQuickSaveLabel(pickupLocation?.city || "My Shop");
                    setQuickSaveFeedback("");
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-brand-black transition"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save pickup to Saved Places
                </button>
              </div>
            )}
          </div>

          {/* Intermediate Stops */}
          {stops.map((stop, idx) => (
            <div key={stop.id}>
              <div className="flex items-center gap-3 relative">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full bg-brand-yellow text-[#15140F] font-display font-extrabold text-[11px] flex items-center justify-center shrink-0 z-10 border border-brand-black/20 tabular-nums"
                >
                  {idx + 1}
                </span>

                <div className="flex-1 flex items-center gap-1.5">
                  <div className="flex-1">
                    <LocationSearch
                      id={`quickbook-stop-${idx}`}
                      required={false}
                      value={stop.address}
                      placeholder={`Stop ${idx + 1} (extra pickup or drop point)`}
                      hasError={Boolean(errors[`stop_${idx}`])}
                      initialPinLocation={stop.location}
                      onChange={(loc) => handleUpdateStop(idx, loc)}
                    />
                  </div>

                  <div className="flex flex-col gap-0.5 shrink-0">
                    {stops.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move stop ${idx + 1} up`}
                        className="w-7 h-5 rounded bg-surface-alt flex items-center justify-center text-muted hover:text-brand-black disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                    )}
                    {stops.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, 1)}
                        disabled={idx === stops.length - 1}
                        aria-label={`Move stop ${idx + 1} down`}
                        className="w-7 h-5 rounded bg-surface-alt flex items-center justify-center text-muted hover:text-brand-black disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveStop(idx)}
                    aria-label={`Remove stop ${idx + 1}`}
                    className="w-9 h-10 rounded-xl bg-surface-alt hover:bg-danger/10 text-muted hover:text-danger flex items-center justify-center shrink-0 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {errors[`stop_${idx}`] && (
                <p
                  role="alert"
                  className="mt-1.5 ml-9 flex items-center gap-1.5 text-xs font-medium text-danger"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors[`stop_${idx}`]}</span>
                </p>
              )}
            </div>
          ))}

          {/* Drop-off field */}
          <div>
            <label htmlFor="quickbook-drop" className="sr-only">
              Drop-off location
            </label>
            <div className="flex items-center gap-3 relative">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full border-2 border-brand-black bg-white flex items-center justify-center shrink-0 z-10"
              >
                <span className="w-2 h-2 rounded-sm bg-brand-black" />
              </span>

              <div className="flex-1">
                <LocationSearch
                  id="quickbook-drop"
                  required={false}
                  value={drop}
                  placeholder="Drop-off town, area, landmark, or PIN"
                  hasError={Boolean(errors.drop)}
                  describedBy={errors.drop ? "quickbook-drop-error" : undefined}
                  initialPinLocation={dropLocation}
                  onChange={(location) => {
                    setDrop(location.address);
                    setDropLocation(location);
                    setQuickSaveFeedback("");
                    if (hasValidCoordinates(location)) {
                      clearFieldError("drop");
                    } else if (submitted) {
                      setErrors((prev) => ({
                        ...prev,
                        drop: location.address.trim()
                          ? "Select a drop-off address from suggestions or pin on the map."
                          : "Please enter a drop-off location.",
                      }));
                    }
                  }}
                />
              </div>
            </div>

            {errors.drop && (
              <p
                id="quickbook-drop-error"
                role="alert"
                className="mt-1.5 ml-9 flex items-center gap-1.5 text-xs font-medium text-danger"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.drop}</span>
              </p>
            )}

            {isSignedIn && hasValidCoordinates(dropLocation) && quickSaveTarget !== "drop" && (
              <div className="mt-1 ml-9">
                <button
                  type="button"
                  onClick={() => {
                    setQuickSaveTarget("drop");
                    setQuickSaveLabel(dropLocation?.city || "Warehouse");
                    setQuickSaveFeedback("");
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-brand-black transition"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save drop-off to Saved Places
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Add Stop button */}
        <div className="mt-3 ml-9 flex items-center justify-between gap-2 flex-wrap">
          {stops.length < MAX_STOPS ? (
            <button
              type="button"
              onClick={handleAddStop}
              className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-brand-black hover:underline underline-offset-2"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Stop ({stops.length}/{MAX_STOPS})
              <span className="font-normal text-muted">· ₹40/stop</span>
            </button>
          ) : (
            <span className="text-xs text-muted">
              Maximum 3 intermediate stops added
            </span>
          )}
        </div>

        {/* Inline Quick-Save Popover */}
        {quickSaveTarget && (
          <div className="mt-3 ml-9 bg-surface-alt rounded-2xl border border-black/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-display font-bold text-brand-black">
                Save {quickSaveTarget === "pickup" ? "Pickup" : "Drop-off"} Address
              </span>
              <button
                type="button"
                onClick={() => setQuickSaveTarget(null)}
                className="text-xs text-muted hover:text-brand-black"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["home", "shop", "warehouse", "office"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setQuickSaveTag(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize border ${
                    quickSaveTag === t
                      ? "bg-brand-black text-white border-brand-black"
                      : "bg-white text-brand-black border-black/10"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={60}
                value={quickSaveLabel}
                onChange={(e) => setQuickSaveLabel(e.target.value)}
                placeholder="Label (e.g., Main Shop)"
                className="flex-1 bg-white rounded-xl px-3 py-2 text-xs font-medium text-brand-black border border-black/10 outline-none focus:border-brand-yellow"
              />
              <button
                type="button"
                onClick={handleQuickSaveSubmit}
                disabled={quickSaving || !quickSaveLabel.trim()}
                className="px-3.5 py-2 rounded-xl bg-brand-black text-white text-xs font-display font-bold disabled:opacity-50 whitespace-nowrap"
              >
                {quickSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        )}

        {quickSaveFeedback && (
          <p className="mt-2 ml-9 text-xs font-medium text-success">
            {quickSaveFeedback}
          </p>
        )}
      </div>

      {/* Vehicle Type Selection */}
      <fieldset
        aria-invalid={errors.vehicleType ? "true" : undefined}
        aria-describedby={
          errors.vehicleType ? "quickbook-vehicle-error" : undefined
        }
      >
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <legend className="text-sm font-display font-bold text-brand-black">
            Select Vehicle Type
          </legend>
          <span className="text-xs text-muted">Starting base fares</span>
        </div>

        <div
          role="radiogroup"
          aria-label="Vehicle type"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {VEHICLE_OPTIONS.map((vehicle) => {
            const Icon = vehicle.icon;
            const isSelected = vehicleType === vehicle.type;

            return (
              <button
                key={vehicle.type}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setVehicleType(vehicle.type);
                  clearFieldError("vehicleType");
                }}
                className={`text-left rounded-2xl border overflow-hidden transition-colors duration-200 flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                  isSelected
                    ? "bg-brand-black text-white border-brand-black"
                    : errors.vehicleType
                    ? "bg-white text-brand-black border-danger/60 hover:border-brand-black/40"
                    : "bg-surface text-brand-black border-black/10 hover:border-brand-black/35"
                }`}
              >
                <div className="relative w-full aspect-[4/3] bg-[#FAF6EE] flex items-center justify-center overflow-hidden">
                  <Icon
                    className="w-7 h-7 text-muted/40 absolute"
                    aria-hidden="true"
                  />
                  <img
                    src={vehicle.image}
                    alt={vehicle.name}
                    referrerPolicy="no-referrer"
                    className="relative z-10 w-full h-full object-cover object-center"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  {isSelected && (
                    <span
                      className="absolute top-2.5 right-2.5 z-20 w-6 h-6 rounded-full bg-brand-black flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <CheckCircle2 className="w-4 h-4 text-brand-yellow" />
                    </span>
                  )}
                </div>

                <div className="p-3.5">
                  <p className="font-display font-bold text-sm leading-snug">
                    {vehicle.name}
                  </p>
                  <p
                    className={`mt-1 text-xs tabular-nums ${
                      isSelected ? "text-white/75" : "text-muted"
                    }`}
                  >
                    {vehicle.capacity} · From ₹{vehicle.startingFare}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {errors.vehicleType && (
          <p
            id="quickbook-vehicle-error"
            role="alert"
            className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.vehicleType}</span>
          </p>
        )}
      </fieldset>

      {/* Submit Action */}
      <div className="space-y-2.5 pt-1">
        <button
          type="submit"
          className="w-full bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-[#15140F] font-display font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 text-base transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-black"
        >
          <Truck className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>
            {bookingMode === "schedule"
              ? selectedVehicleObj
                ? `Schedule ${selectedVehicleObj.name}`
                : "Schedule Pickup & View Fare"
              : selectedVehicleObj
                ? `Quick Book ${selectedVehicleObj.name}`
                : "Continue to Fare Estimate"}
          </span>
        </button>

        <p className="text-center text-xs text-muted">
          Works across all Indian towns &amp; PIN codes · Transparent multi-stop pricing
        </p>
      </div>
    </form>
  );
}
