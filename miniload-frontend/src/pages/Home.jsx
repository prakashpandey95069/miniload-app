import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Truck,
  MapPin,
  Loader2,
  ArrowRight,
  ArrowLeftRight,
  PlusCircle,
  Search,
  ShieldCheck,
  Lock,
  KeyRound,
} from "lucide-react";

import LocationMap from "../components/LocationMap";
import LocationSearch from "../components/LocationSearch";
import QuickBook from "../components/QuickBook";
import PromoBanner from "../components/PromoBanner";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { reverseGeocode } from "../services/locationService";
import { browseReturnTrucks } from "../services/returnLoadService";

const CATEGORIES = [
  { id: "Furniture", label: "Furniture" },
  { id: "Electronics", label: "Electronics" },
  { id: "Shop Stock", label: "Shop Stock" },
  { id: "Industrial", label: "Industrial" },
];

const POPULAR_CORRIDORS = [
  { origin: "Bangalore", destination: "Gorakhpur" },
  { origin: "Mumbai", destination: "Lucknow" },
  { origin: "Delhi", destination: "Patna" },
];

const FLEET_LINEUP = [
  {
    id: "e_rickshaw",
    name: "E-Rickshaw Loader",
    meta: "300 kg · ₹150+ base",
    use: "Cartons & local shop drops",
    image: "/images/vehicle-erickshaw.jpg",
    target: "local",
  },
  {
    id: "tata_ace",
    name: "Tata Ace",
    meta: "750 kg · ₹250+ base",
    use: "Furniture & appliances",
    image: "/images/vehicle-tata-ace.jpg",
    target: "local",
  },
  {
    id: "pickup_8ft",
    name: "8ft Pickup Truck",
    meta: "1,200 kg · ₹400+ base",
    use: "Commercial & bulky stock",
    image: "/images/vehicle-pickup-8ft.jpg",
    target: "local",
  },
  {
    id: "heavy_return",
    name: "Containers & 40ft Trailer",
    meta: "4–35 MT · Return bids",
    use: "Interstate highway freight",
    image: "/images/long-route-trailer.jpg",
    target: "return",
  },
];

const formatInr = (value) => `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLanguage();

  const [audienceOverride, setAudienceOverride] = useState(null); // null | 'shipper' | 'driver'
  const [serviceMode, setServiceMode] = useState("local"); // 'local' | 'long'
  const [bookingMode, setBookingMode] = useState("quick");
  const [visualMode, setVisualMode] = useState("fleet"); // 'fleet' | 'map'

  const showDriverHero =
    audienceOverride === "driver" ||
    (audienceOverride === null && user?.role === "driver");

  // Long-route quick corridor search
  const [routeFrom, setRouteFrom] = useState("");
  const [routeTo, setRouteTo] = useState("");

  // Real public return-load snapshot (sanitized server-side: no min_expected_rate, no phone numbers)
  const [liveTrucks, setLiveTrucks] = useState([]);
  const [liveStats, setLiveStats] = useState(null);
  const [snapshotLoading, setSnapshotLoading] = useState(true);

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

  useEffect(() => {
    let cancelled = false;
    browseReturnTrucks()
      .then((res) => {
        if (cancelled) return;
        setLiveTrucks(Array.isArray(res?.trucks) ? res.trucks.slice(0, 3) : []);
        setLiveStats(res?.stats || null);
      })
      .catch(() => {
        if (!cancelled) {
          setLiveTrucks([]);
          setLiveStats(null);
        }
      })
      .finally(() => {
        if (!cancelled) setSnapshotLoading(false);
      });
    return () => {
      cancelled = true;
    };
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

  const handleLongRouteSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const cleanFrom = routeFrom.trim().slice(0, 60);
    const cleanTo = routeTo.trim().slice(0, 60);
    if (cleanFrom) params.set("origin", cleanFrom);
    if (cleanTo) params.set("destination", cleanTo);
    const query = params.toString();
    navigate(`/return-loads${query ? `?${query}` : ""}`);
  };

  const scrollToBooking = () => {
    setServiceMode("local");
    document
      .getElementById("quick-book")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isDriver = user?.role === "driver";
  const isAdmin = user?.role === "admin";
  const dashboardHref = isAdmin
    ? "/dashboard/admin"
    : isDriver
    ? "/dashboard/driver"
    : "/dashboard/user";

  return (
    <main className="min-h-dvh bg-surface font-body">
      <PromoBanner
        onBookNow={() => {
          scrollToBooking();
          document.getElementById("quickbook-drop")?.focus();
        }}
      />

      {/* 1. Unified Hero + Instant Booking / Long-Route Search */}
      <section
        id="quick-book"
        className="bg-white border-b border-black/8 px-4 sm:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16 scroll-mt-20"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* LEFT: Clean Headline + Single Focused Action Card */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="max-w-lg mb-5 sm:mb-6">
              <h1 className="text-brand-black font-display font-extrabold text-[32px] sm:text-[42px] leading-[1.08] tracking-tight text-balance">
                {showDriverHero ? t("hero_driver_title") : t("hero_title")}
              </h1>
              <p className="mt-3 text-muted text-[15px] sm:text-base leading-relaxed">
                {showDriverHero ? t("hero_driver_subtitle") : t("hero_subtitle")}
              </p>

              {/* Quiet audience switcher so shippers & truck owners each see their own benefits */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    const next = showDriverHero ? "shipper" : "driver";
                    setAudienceOverride(next);
                    setVisualMode("fleet");
                    if (next === "driver") setServiceMode("long");
                  }}
                  className="inline-flex items-center gap-1 text-brand-black hover:underline underline-offset-4"
                >
                  <span>
                    {showDriverHero
                      ? t("hero_switch_to_shipper")
                      : t("hero_switch_to_driver")}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
                {user && (
                  <>
                    <span className="text-black/20" aria-hidden="true">·</span>
                    <Link
                      to={dashboardHref}
                      className="text-muted hover:text-brand-black transition-colors"
                    >
                      {isAdmin
                        ? t("nav_admin")
                        : isDriver
                        ? t("home_role_driver_cta_panel")
                        : t("home_role_shipper_cta_track")}
                    </Link>
                  </>
                )}
              </div>
            </div>

            {showDriverHero ? (
              <div className="bg-surface rounded-3xl border border-black/8 p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display font-extrabold text-xl sm:text-2xl text-brand-black leading-snug text-balance">
                    {t("hero_driver_card_title")}
                  </h2>
                  <p className="mt-2 text-sm text-muted leading-relaxed">
                    {t("hero_driver_card_desc")}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to="/return-loads?tab=post"
                    className="flex-1 bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-[#15140F] font-display font-bold py-3.5 px-5 rounded-2xl inline-flex items-center justify-center gap-2 text-sm transition-all whitespace-nowrap"
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t("home_role_driver_cta_post")}</span>
                  </Link>
                  <Link
                    to={isDriver ? "/dashboard/driver" : "/register?role=driver"}
                    className="flex-1 bg-brand-black hover:opacity-90 text-white font-display font-bold py-3.5 px-5 rounded-2xl inline-flex items-center justify-center gap-2 text-sm transition-opacity whitespace-nowrap"
                  >
                    <span>
                      {isDriver
                        ? t("home_role_driver_cta_panel")
                        : t("home_role_driver_cta_primary")}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/8 text-xs">
                  <span className="text-muted">
                    14ft Canter · 32ft Container · 40ft Trailer
                  </span>
                  <Link
                    to="/return-loads?tab=my"
                    className="font-display font-bold text-brand-black hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    {t("hero_driver_deals_cta")}
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Service Scope Switch: Local Mini-Truck vs Long Route / Return */}
                <div
                  role="tablist"
                  aria-label="Service type"
                  className="grid grid-cols-2 sm:inline-flex sm:self-start w-full sm:w-auto items-center p-1 mb-4 bg-surface rounded-2xl border border-black/8 gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={serviceMode === "local"}
                    onClick={() => setServiceMode("local")}
                    className={`inline-flex items-center justify-center gap-1.5 min-w-0 px-3 sm:px-4 py-2.5 sm:py-2 text-xs sm:text-[13px] font-display font-bold rounded-xl transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                      serviceMode === "local"
                        ? "bg-brand-black text-white"
                        : "text-muted hover:text-brand-black"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t("hero_tab_local")}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={serviceMode === "long"}
                    onClick={() => {
                      setServiceMode("long");
                      setVisualMode("fleet");
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 min-w-0 px-3 sm:px-4 py-2.5 sm:py-2 text-xs sm:text-[13px] font-display font-bold rounded-xl transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
                      serviceMode === "long"
                        ? "bg-brand-yellow text-[#15140F]"
                        : "text-muted hover:text-brand-black"
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t("hero_tab_long")}</span>
                  </button>
                </div>

                <div className="bg-surface rounded-3xl border border-black/8 p-5 sm:p-6">
                  {serviceMode === "long" ? (
                    <div className="space-y-5">
                      <div>
                        <h2 className="font-display font-extrabold text-xl sm:text-2xl text-brand-black leading-snug text-balance">
                          {t("hero_long_card_title")}
                        </h2>
                        <p className="mt-2 text-sm text-muted leading-relaxed">
                      {t("hero_long_card_desc")}
                    </p>
                  </div>

                  {/* Direct Return-Truck Search Form */}
                  <form onSubmit={handleLongRouteSearch} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={60}
                        value={routeFrom}
                        onChange={(e) => setRouteFrom(e.target.value)}
                        placeholder={t("home_quick_from")}
                        aria-label={t("home_quick_from")}
                        className="w-full bg-white rounded-xl px-4 py-3 text-sm font-medium outline-none border border-black/10 focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                      />
                      <input
                        type="text"
                        maxLength={60}
                        value={routeTo}
                        onChange={(e) => setRouteTo(e.target.value)}
                        placeholder={t("home_quick_to")}
                        aria-label={t("home_quick_to")}
                        className="w-full bg-white rounded-xl px-4 py-3 text-sm font-medium outline-none border border-black/10 focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25 transition"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-[#15140F] font-display font-bold py-3.5 px-5 rounded-2xl inline-flex items-center justify-center gap-2 text-sm transition-all whitespace-nowrap"
                    >
                      <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t("home_quick_search_btn")}</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/8 text-xs">
                    <span className="text-muted">
                      14ft Canter · 32ft Container · 40ft Trailer
                    </span>
                    <Link
                      to="/return-loads?tab=post"
                      className="inline-flex items-center gap-1 font-display font-bold text-brand-black hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      <PlusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t("hero_long_post_cta")}</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <>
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
                        {t("hero_quick_book")}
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
                        {t("hero_detailed_load")}
                      </button>
                    </div>

                    <span className="text-xs text-muted hidden sm:inline whitespace-nowrap tabular-nums">
                      {t("hero_base_from")}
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
                          <p className="ml-9 text-xs font-medium text-danger" role="alert">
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
                              max="50000"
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
                            aria-pressed={formData.isFragile}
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
                        <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Find matching vehicles</span>
                      </button>
                    </form>
                  )}
                </>
              )}
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Clean Fleet Photo / Optional Live Map Toggle */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="relative flex-1 min-h-[280px] sm:min-h-[380px] lg:min-h-0 rounded-3xl overflow-hidden border border-black/8 bg-surface-alt flex items-center justify-center">
              {visualMode === "fleet" ? (
                <>
                  <img
                    src={
                      showDriverHero || serviceMode === "long"
                        ? "/images/long-route-trailer.jpg"
                        : "/images/miniload-hero-fleet.jpg"
                    }
                    alt={
                      showDriverHero || serviceMode === "long"
                        ? "Long-route heavy yellow and black articulated trailer truck on an Indian highway"
                        : "MiniLoad delivery fleet with E-Rickshaw Loader, Tata Ace mini-truck, and 8ft Pickup truck"
                    }
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
                  />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-white/95 text-xs sm:text-sm font-medium">
                    <span>
                      {showDriverHero || serviceMode === "long"
                        ? t("hero_fleet_long_label")
                        : t("hero_fleet_local_label")}
                    </span>
                    <span className="text-white/80 tabular-nums">
                      {showDriverHero || serviceMode === "long" ? "4–35 MT" : "300–1,200 kg"}
                    </span>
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
                className="absolute top-4 right-4 z-10 inline-flex items-center p-1 bg-white/95 backdrop-blur-sm rounded-xl border border-black/8"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === "fleet"}
                  onClick={() => setVisualMode("fleet")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    visualMode === "fleet"
                      ? "bg-brand-black text-white"
                      : "text-brand-black/75 hover:text-brand-black"
                  }`}
                >
                  {t("hero_fleet_btn")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === "map"}
                  onClick={() => setVisualMode("map")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    visualMode === "map"
                      ? "bg-brand-black text-white"
                      : "text-brand-black/75 hover:text-brand-black"
                  }`}
                >
                  {t("hero_map_btn")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dual-Audience Quick Actions: Shippers vs Drivers / Truck Owners */}
      <section className="px-4 sm:px-8 py-12 sm:py-16 border-b border-black/8 bg-surface">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* For Customers & Transport Companies */}
          <div className="bg-white rounded-3xl border border-black/8 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">
                {t("home_role_shipper_kicker")}
              </p>
              <h2 className="mt-2 font-display font-extrabold text-2xl sm:text-[26px] text-brand-black leading-tight text-balance">
                {t("home_role_shipper_title")}
              </h2>
              <p className="mt-3 text-sm sm:text-[15px] text-muted leading-relaxed">
                {t("home_role_shipper_desc")}
              </p>
            </div>

            <div className="mt-7 pt-5 border-t border-black/8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={scrollToBooking}
                className="bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl transition-all whitespace-nowrap shrink-0"
              >
                {t("home_role_shipper_cta_local")}
              </button>
              <Link
                to="/return-loads"
                className="border border-black/12 hover:bg-surface-alt text-brand-black font-display font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {t("home_role_shipper_cta_return")}
              </Link>
              <Link
                to={user && user.role === "customer" ? "/dashboard/user" : "/login"}
                className="text-xs sm:text-sm font-semibold text-muted hover:text-brand-black hover:underline underline-offset-4 px-1 py-2 whitespace-nowrap shrink-0"
              >
                {t("home_role_shipper_cta_track")}
              </Link>
            </div>
          </div>

          {/* For Drivers & Fleet Owners */}
          <div className="bg-brand-black text-white rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-brand-yellow">
                {t("home_role_driver_kicker")}
              </p>
              <h2 className="mt-2 font-display font-extrabold text-2xl sm:text-[26px] text-white leading-tight text-balance">
                {t("home_role_driver_title")}
              </h2>
              <p className="mt-3 text-sm sm:text-[15px] text-white/75 leading-relaxed">
                {t("home_role_driver_desc")}
              </p>
            </div>

            <div className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-3">
              {isDriver ? (
                <Link
                  to="/dashboard/driver"
                  className="bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl transition-all whitespace-nowrap shrink-0"
                >
                  {t("home_role_driver_cta_panel")}
                </Link>
              ) : (
                <Link
                  to="/register?role=driver"
                  className="bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl transition-all whitespace-nowrap shrink-0"
                >
                  {t("home_role_driver_cta_primary")}
                </Link>
              )}
              <Link
                to="/return-loads?tab=post"
                className="border border-white/25 hover:bg-white/10 text-white font-display font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {t("home_role_driver_cta_post")}
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="text-xs sm:text-sm font-semibold text-white/75 hover:text-white hover:underline underline-offset-4 px-1 py-2 whitespace-nowrap shrink-0"
                >
                  {t("home_role_driver_cta_login")}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Live Return-Load Exchange Snapshot + Fleet Lineup */}
      <section className="bg-white border-b border-black/8 px-4 sm:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Live Return-Load Exchange Snapshot (real Cloud SQL data only) */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/8">
              <div>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight text-balance">
                  {t("home_corridor_title")}
                </h2>
                <p className="mt-1.5 text-sm text-muted max-w-xl">
                  {t("home_corridor_subtitle")}
                </p>
              </div>
              <Link
                to="/return-loads"
                className="inline-flex items-center gap-1.5 text-sm font-display font-bold text-brand-black hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                <span>{t("home_corridor_open_all")}</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            {liveStats && liveStats.openTrucks > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-b border-black/8 tabular-nums">
                <div>
                  <p className="text-xs text-muted">{t("rl_stat_open")}</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-brand-black">
                    {liveStats.openTrucks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t("rl_stat_urgent")}</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-brand-black">
                    {liveStats.urgentTrucks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t("rl_stat_discount")}</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-success">
                    {liveStats.avgDiscountPct}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t("rl_stat_saved")}</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-brand-black">
                    {formatInr(liveStats.totalSavedInr)}
                  </p>
                </div>
              </div>
            )}

            {snapshotLoading ? (
              <div className="py-8 flex items-center gap-2 text-sm text-muted">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading return-load routes...</span>
              </div>
            ) : liveTrucks.length > 0 ? (
              <div className="divide-y divide-black/8">
                {liveTrucks.map((truck) => {
                  const savings = Math.max(
                    0,
                    Number(truck.standard_market_rate || 0) - Number(truck.current_ask_rate || 0)
                  );
                  return (
                    <Link
                      key={truck.id}
                      to={`/return-loads?origin=${encodeURIComponent(
                        truck.origin_city || ""
                      )}&destination=${encodeURIComponent(truck.destination_city || "")}`}
                      className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:opacity-85 transition-opacity"
                    >
                      <div className="min-w-0">
                        <p className="font-display font-bold text-base sm:text-lg text-brand-black">
                          {truck.origin_city} → {truck.destination_city}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {truck.vehicle_label || truck.vehicle_type}
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{truck.capacity_tons} MT</span>
                          {truck.is_urgent_empty && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-semibold text-danger">
                                {t("rl_urgent_tag")}
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-6 shrink-0 tabular-nums">
                        <div className="text-left sm:text-right">
                          <p className="text-xs text-muted line-through">
                            {formatInr(truck.standard_market_rate)}
                          </p>
                          <p className="font-display font-extrabold text-base text-brand-black">
                            {formatInr(truck.current_ask_rate)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold text-success">
                            Save {formatInr(savings)}
                          </p>
                          <span className="text-xs font-semibold text-brand-black inline-flex items-center gap-1 group-hover:underline underline-offset-4">
                            {t("rl_bid_btn")}
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="pt-6">
                <p className="text-xs font-semibold text-muted mb-4">
                  {t("home_corridor_popular")}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {POPULAR_CORRIDORS.map((corridor) => (
                    <Link
                      key={`${corridor.origin}-${corridor.destination}`}
                      to={`/return-loads?origin=${encodeURIComponent(
                        corridor.origin
                      )}&destination=${encodeURIComponent(corridor.destination)}`}
                      className="flex items-center justify-between gap-3 py-4 px-5 rounded-2xl bg-surface border border-black/8 hover:border-brand-yellow transition-colors"
                    >
                      <span className="font-display font-bold text-sm text-brand-black">
                        {corridor.origin} → {corridor.destination}
                      </span>
                      <ArrowRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Fleet Lineup */}
          <div>
            <div className="mb-6">
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight text-balance">
                {t("home_fleet_title")}
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                {t("home_fleet_subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FLEET_LINEUP.map((item) => {
                const isReturn = item.target === "return";
                const cardBody = (
                  <>
                    <div className="aspect-[4/3] w-full overflow-hidden bg-surface-alt flex items-center justify-center">
                      <img
                        src={item.image}
                        alt={`${item.name} — ${item.use}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="font-display font-bold text-[15px] text-brand-black">
                        {item.name}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-brand-black/80 tabular-nums">
                        {item.meta}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{item.use}</p>
                    </div>
                  </>
                );

                return isReturn ? (
                  <Link
                    key={item.id}
                    to="/return-loads"
                    className="group rounded-2xl overflow-hidden bg-surface border border-black/8 hover:border-brand-yellow transition-colors text-left"
                  >
                    {cardBody}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={scrollToBooking}
                    className="group rounded-2xl overflow-hidden bg-surface border border-black/8 hover:border-brand-yellow transition-colors text-left"
                  >
                    {cardBody}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Trust, Security & Anti-Bypass Guarantees */}
      <section className="px-4 sm:px-8 py-12 sm:py-16 border-b border-black/8 bg-surface">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-black tracking-tight text-balance">
              {t("home_trust_title")}
            </h2>
            <p className="mt-2 text-sm sm:text-[15px] text-muted">
              {t("home_trust_subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-black/8">
            <div>
              <ShieldCheck className="w-5 h-5 text-brand-yellow mb-3" aria-hidden="true" />
              <h3 className="font-display font-bold text-base text-brand-black">
                {t("home_trust_1_title")}
              </h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                {t("home_trust_1_desc")}
              </p>
            </div>

            <div>
              <Lock className="w-5 h-5 text-brand-yellow mb-3" aria-hidden="true" />
              <h3 className="font-display font-bold text-base text-brand-black">
                {t("home_trust_2_title")}
              </h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                {t("home_trust_2_desc")}
              </p>
            </div>

            <div>
              <KeyRound className="w-5 h-5 text-brand-yellow mb-3" aria-hidden="true" />
              <h3 className="font-display font-bold text-base text-brand-black">
                {t("home_trust_3_title")}
              </h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                {t("home_trust_3_desc")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Quiet Business Footer */}
      <footer className="bg-white px-4 sm:px-8 py-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-muted">
          <div>
            <span className="font-display font-extrabold text-sm text-brand-black">
              Mini<span className="text-brand-yellow">Load</span>
            </span>
            <p className="mt-1">{t("home_footer_note")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium">
            <Link to="/return-loads" className="hover:text-brand-black transition-colors whitespace-nowrap">
              {t("nav_return_loads")}
            </Link>
            <Link to="/register?role=driver" className="hover:text-brand-black transition-colors whitespace-nowrap">
              {t("home_role_driver_cta_primary")}
            </Link>
            <Link to="/about" className="hover:text-brand-black transition-colors whitespace-nowrap">
              {t("nav_about")}
            </Link>
            {!user && (
              <Link to="/login" className="hover:text-brand-black transition-colors whitespace-nowrap">
                {t("nav_login")}
              </Link>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
}