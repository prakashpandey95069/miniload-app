import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpDown,
  Bike,
  CheckCircle2,
  Loader2,
  MapPin,
  Package,
  Truck,
} from "lucide-react";

import LocationSearch from "./LocationSearch";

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

export default function QuickBook({
  initialPickup = "",
  initialPickupLocation = null,
  onBookingSubmit,
}) {
  const navigate = useNavigate();

  const [pickup, setPickup] = useState(initialPickup);
  const [pickupLocation, setPickupLocation] = useState(initialPickupLocation);

  const [drop, setDrop] = useState("");
  const [dropLocation, setDropLocation] = useState(null);

  const [vehicleType, setVehicleType] = useState("");

  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const [locationLoading, setLocationLoading] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState("");

  useEffect(() => {
    if (initialPickup && !pickup && initialPickupLocation) {
      setPickup(initialPickup);
      setPickupLocation(initialPickupLocation);
    }
  }, [initialPickup, initialPickupLocation, pickup]);

  const validateForm = (state) => {
    const nextErrors = {};

    if (!state.pickup.trim()) {
      nextErrors.pickup = "Please enter a pickup location.";
    } else if (!hasValidCoordinates(state.pickupLocation)) {
      nextErrors.pickup =
        "Select a pickup address from the suggestions or use GPS.";
    }

    if (!state.drop.trim()) {
      nextErrors.drop = "Please enter a drop-off location.";
    } else if (!hasValidCoordinates(state.dropLocation)) {
      nextErrors.drop =
        "Select a drop-off address from the suggestions so we can route your trip.";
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
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );

          if (!response.ok) {
            throw new Error("Unable to fetch address");
          }

          const data = await response.json();
          const address = data.address || {};
          const city =
            address.city ||
            address.town ||
            address.village ||
            address.municipality ||
            "";

          const readableAddress = [
            address.road,
            address.neighbourhood,
            address.suburb,
            city,
            address.state,
            address.postcode,
          ]
            .filter(Boolean)
            .join(", ");

          const resolvedAddress = readableAddress || data.display_name || "";

          setPickup(resolvedAddress);
          setPickupLocation({
            address: resolvedAddress,
            city,
            state: address.state || "",
            pincode: address.postcode || "",
            latitude,
            longitude,
          });
          clearFieldError("pickup");
        } catch {
          setGpsFeedback(
            "Could not look up your street address. Please search manually."
          );
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        setLocationLoading(false);
        if (error?.code === error?.PERMISSION_DENIED) {
          setGpsFeedback(
            "Location permission denied. Allow access or search your address manually."
          );
        } else if (error?.code === error?.TIMEOUT) {
          setGpsFeedback("Location request timed out. Please try again.");
        } else {
          setGpsFeedback("Unable to detect location. Search your address manually.");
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
          vehicleType,
        })
      );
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
      vehicleType,
    });

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      const firstErrorField = ["pickup", "drop", "vehicleType"].find(
        (key) => validationErrors[key]
      );
      if (firstErrorField === "pickup") {
        document.getElementById("quickbook-pickup")?.focus();
      } else if (firstErrorField === "drop") {
        document.getElementById("quickbook-drop")?.focus();
      }
      return;
    }

    const chosenVehicle = VEHICLE_OPTIONS.find((v) => v.type === vehicleType);

    const bookingDetails = {
      pickup: pickup.trim(),
      pickupLocation,
      drop: drop.trim(),
      dropLocation,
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
      className="space-y-6"
    >
      {/* Route Inputs */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-display font-bold text-brand-black">
            Pickup &amp; Drop-off
          </span>
          <button
            type="button"
            onClick={handleSwapLocations}
            disabled={!pickup && !drop}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow rounded-md px-2 py-1"
          >
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
            Swap
          </button>
        </div>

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
                  placeholder="Enter pickup location"
                  hasError={Boolean(errors.pickup)}
                  describedBy={
                    errors.pickup ? "quickbook-pickup-error" : undefined
                  }
                  onChange={(location) => {
                    setPickup(location.address);
                    setPickupLocation(location);
                    setGpsFeedback("");
                    if (hasValidCoordinates(location)) {
                      clearFieldError("pickup");
                      clearFieldError("drop");
                    } else if (submitted) {
                      setErrors((prev) => ({
                        ...prev,
                        pickup: location.address.trim()
                          ? "Select a pickup address from the suggestions or use GPS."
                          : "Please enter a pickup location.",
                      }));
                    }
                  }}
                />

                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locationLoading}
                  title="Use current location"
                  aria-label="Use current GPS location for pickup"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-brand-black hover:bg-black/5 transition z-10 focus-visible:outline-2 focus-visible:outline-brand-yellow"
                >
                  {locationLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MapPin className="w-4 h-4" />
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
          </div>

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
                  placeholder="Enter drop-off location"
                  hasError={Boolean(errors.drop)}
                  describedBy={errors.drop ? "quickbook-drop-error" : undefined}
                  onChange={(location) => {
                    setDrop(location.address);
                    setDropLocation(location);
                    if (hasValidCoordinates(location)) {
                      clearFieldError("drop");
                    } else if (submitted) {
                      setErrors((prev) => ({
                        ...prev,
                        drop: location.address.trim()
                          ? "Select a drop-off address from the suggestions so we can route your trip."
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
          </div>
        </div>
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
          className="w-full bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-brand-black font-display font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 text-base transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-black"
        >
          <Truck className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>
            {selectedVehicleObj
              ? `Quick Book ${selectedVehicleObj.name}`
              : "Continue to Fare Estimate"}
          </span>
        </button>

        <p className="text-center text-xs text-muted">
          Instant fare breakdown before confirming · Verified local drivers
        </p>
      </div>
    </form>
  );
}
