import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Truck, MapPin, Loader2 } from "lucide-react";

import LocationMap from "../components/LocationMap";
import LocationSearch from "../components/LocationSearch";
import QuickBook from "../components/QuickBook";
import PromoBanner from "../components/PromoBanner";
import { reverseGeocode } from "../services/locationService";

const CATEGORIES = [
  { id: "Furniture", label: "Furniture" },
  { id: "Electronics", label: "Electronics" },
  { id: "Shop Stock", label: "Shop Stock" },
  { id: "Industrial", label: "Industrial" },
];

export default function Home() {
  const navigate = useNavigate();

  const [bookingMode, setBookingMode] = useState("quick");
  const [visualMode, setVisualMode] = useState("fleet"); // 'fleet' | 'map'

  const [formData, setFormData] = useState({
    pickup: "",
    pickupLocation: null,
    drop: "",
    dropLocation: null,
    goodsCategory: "Furniture",
    approxWeight: "",
    isFragile: false,
  });

  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");

  const getCurrentLocation = (silent = false) => {
    if (!navigator.geolocation) {
      if (!silent) {
        setLocationError("Geolocation is not supported by your browser.");
      }
      return;
    }

    setLocationLoading(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
          const location = await reverseGeocode(latitude, longitude);
          const readableAddress =
            location?.displayName ||
            [location?.name, location?.city, location?.state, location?.pincode]
              .filter(Boolean)
              .join(", ");

          if (readableAddress) {
            setFormData((prev) => ({
              ...prev,
              pickup: readableAddress,
              pickupLocation: {
                address: readableAddress,
                city: location?.city || "",
                state: location?.state || "",
                pincode: location?.pincode || "",
                latitude: location?.latitude ?? latitude,
                longitude: location?.longitude ?? longitude,
              },
            }));
          } else if (!silent) {
            setLocationError("Could not fetch your address.");
          }
        } catch (error) {
          if (!silent) {
            console.warn("Reverse geocoding error:", error);
            setLocationError("Could not fetch your address.");
          }
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        setLocationLoading(false);
        if (silent) return;
        if (error?.code === error?.PERMISSION_DENIED) {
          setLocationError(
            "Location permission denied. Search your address manually."
          );
        } else if (error?.code === error?.TIMEOUT) {
          setLocationError("Location request timed out. Please try again.");
        } else {
          setLocationError("Unable to detect location. Search manually.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    getCurrentLocation(true);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.pickupLocation?.latitude || !formData.pickupLocation?.longitude) {
      setLocationError("Please select a pickup location from the suggestions.");
      return;
    }

    if (!formData.dropLocation?.latitude || !formData.dropLocation?.longitude) {
      setLocationError("Please select a drop location from the suggestions.");
      return;
    }

    setLocationError("");
    navigate("/booking", { state: { bookingDetails: formData } });
  };

  return (
    <main className="min-h-screen bg-surface font-body">
      <PromoBanner
        onBookNow={() => {
          document
            .getElementById("quick-book")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
          document.getElementById("quickbook-drop")?.focus();
        }}
      />

      {/* Unified Calm Hero + Instant Booking */}
      <section
        id="quick-book"
        className="bg-white border-b border-black/6 px-4 sm:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16 scroll-mt-20"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* LEFT: Clean Headline + Focused Booking Card */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="max-w-lg mb-6 sm:mb-7">
              <h1 className="text-brand-black font-display font-extrabold text-3xl sm:text-[42px] leading-[1.08] tracking-tight text-balance">
                Move goods in minutes, not phone calls.
              </h1>
              <p className="mt-3 text-muted text-[15px] sm:text-base leading-relaxed">
                Upfront mini-truck fares for furniture, shop stock, and local deliveries.
              </p>
            </div>

            <div className="bg-surface rounded-3xl border border-black/8 p-5 sm:p-6">
              {/* Quiet Booking Mode Switch */}
              <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-black/8">
                <div
                  role="tablist"
                  aria-label="Booking mode"
                  className="inline-flex items-center p-1 bg-surface-alt rounded-xl"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bookingMode === "quick"}
                    onClick={() => setBookingMode("quick")}
                    className={`px-3.5 py-1.5 text-xs font-display font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      bookingMode === "quick"
                        ? "bg-white text-brand-black shadow-xs"
                        : "text-muted hover:text-brand-black"
                    }`}
                  >
                    Quick Book
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bookingMode === "detailed"}
                    onClick={() => setBookingMode("detailed")}
                    className={`px-3.5 py-1.5 text-xs font-display font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      bookingMode === "detailed"
                        ? "bg-white text-brand-black shadow-xs"
                        : "text-muted hover:text-brand-black"
                    }`}
                  >
                    Detailed Load
                  </button>
                </div>

                <span className="text-xs text-muted hidden sm:inline whitespace-nowrap">
                  From ₹150 base
                </span>
              </div>

              {bookingMode === "quick" ? (
                <QuickBook
                  initialPickup={formData.pickup}
                  initialPickupLocation={formData.pickupLocation}
                />
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="relative space-y-3">
                    <div
                      aria-hidden="true"
                      className="absolute left-[11px] top-6 bottom-6 w-[2px] border-l-2 border-dashed border-brand-yellow pointer-events-none"
                    />

                    <div className="flex items-center gap-3 relative">
                      <span className="w-6 h-6 rounded-full bg-brand-black flex items-center justify-center shrink-0 z-10">
                        <span className="w-2 h-2 rounded-full bg-brand-yellow" />
                      </span>
                      <div className="flex-1 relative">
                        <LocationSearch
                          value={formData.pickup}
                          placeholder="Pickup address"
                          rightInsetClass="pr-28"
                          onChange={(location) => {
                            setFormData((prev) => ({
                              ...prev,
                              pickup: location.address,
                              pickupLocation: location,
                            }));
                            setLocationError("");
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => getCurrentLocation(false)}
                          disabled={locationLoading}
                          title="Use current location"
                          aria-label="Use current location"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-black hover:opacity-70 transition z-10"
                        >
                          {locationLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <MapPin className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 relative">
                      <span className="w-6 h-6 rounded-full border-2 border-brand-black bg-white flex items-center justify-center shrink-0 z-10">
                        <span className="w-2 h-2 rounded-sm bg-brand-black" />
                      </span>
                      <div className="flex-1">
                        <LocationSearch
                          value={formData.drop}
                          placeholder="Drop-off address"
                          onChange={(location) => {
                            setFormData((prev) => ({
                              ...prev,
                              drop: location.address,
                              dropLocation: location,
                            }));
                            setLocationError("");
                          }}
                        />
                      </div>
                    </div>

                    {locationError && (
                      <p className="ml-9 text-xs font-medium text-danger">
                        {locationError}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-display font-bold text-brand-black mb-2">
                      Goods category
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CATEGORIES.map((category) => {
                        const selected = formData.goodsCategory === category.id;
                        return (
                          <button
                            key={category.id}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                goodsCategory: category.id,
                              }))
                            }
                            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                              selected
                                ? "bg-brand-black text-white"
                                : "bg-white text-muted border border-black/8 hover:text-brand-black"
                            }`}
                          >
                            {category.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="detailed-weight"
                        className="block text-xs font-display font-bold text-brand-black mb-2"
                      >
                        Approx. weight
                      </label>
                      <div className="relative">
                        <input
                          id="detailed-weight"
                          type="number"
                          name="approxWeight"
                          required
                          min="1"
                          placeholder="e.g. 150"
                          value={formData.approxWeight}
                          onChange={handleChange}
                          className="w-full bg-white rounded-xl px-4 py-3 pr-12 text-sm font-medium outline-none border border-black/10 focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/20 transition tabular-nums"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">
                          kg
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-display font-bold text-brand-black mb-2">
                        Fragile handling
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            isFragile: !prev.isFragile,
                          }))
                        }
                        className={`w-full h-[46px] rounded-xl flex items-center justify-between px-3.5 transition border ${
                          formData.isFragile
                            ? "bg-danger/8 border-danger/50"
                            : "bg-white border-black/10"
                        }`}
                      >
                        <span
                          className={`text-xs font-semibold ${
                            formData.isFragile ? "text-danger" : "text-muted"
                          }`}
                        >
                          {formData.isFragile ? "Handle carefully" : "Standard"}
                        </span>
                        <span
                          className={`w-9 h-5 rounded-full p-0.5 flex transition-colors ${
                            formData.isFragile
                              ? "bg-danger justify-end"
                              : "bg-black/15 justify-start"
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                        </span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-[#15140F] font-display font-bold py-3.5 px-6 rounded-2xl flex items-center justify-center gap-2 text-sm sm:text-base transition-all"
                  >
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Find matching vehicles</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT: Clean Fleet Photo / Optional Live Map Toggle */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="relative flex-1 min-h-[280px] sm:min-h-[380px] lg:min-h-0 rounded-3xl overflow-hidden border border-black/8 bg-surface-alt">
              {visualMode === "fleet" ? (
                <>
                  <img
                    src="/images/miniload-hero-fleet.jpg"
                    alt="MiniLoad delivery fleet with E-Rickshaw Loader, Tata Ace mini-truck, and 8ft Pickup truck"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                  />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-white/95 text-xs sm:text-sm font-medium">
                    <span>E-Rickshaw · Tata Ace · 8ft Pickup</span>
                    <span className="text-white/75 tabular-nums">300–1,200 kg</span>
                  </div>
                </>
              ) : (
                <div className="w-full h-[340px] lg:absolute lg:inset-0 lg:h-full">
                  <LocationMap height="100%" />
                </div>
              )}

              {/* Subtle Fleet / Live Map switcher */}
              <div
                role="tablist"
                aria-label="Preview view"
                className="absolute top-4 right-4 z-10 inline-flex items-center p-1 bg-white/92 backdrop-blur-sm rounded-xl border border-black/8 shadow-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === "fleet"}
                  onClick={() => setVisualMode("fleet")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    visualMode === "fleet"
                      ? "bg-brand-black text-white"
                      : "text-brand-black/70 hover:text-brand-black"
                  }`}
                >
                  Fleet
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === "map"}
                  onClick={() => setVisualMode("map")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    visualMode === "map"
                      ? "bg-brand-black text-white"
                      : "text-brand-black/70 hover:text-brand-black"
                  }`}
                >
                  Live Map
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}