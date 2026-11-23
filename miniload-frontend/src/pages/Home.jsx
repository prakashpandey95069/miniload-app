import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Truck, Package, MapPin, Loader2 } from "lucide-react";

import LocationMap from "../components/LocationMap";
import LocationSearch from "../components/LocationSearch";

const CATEGORIES = [
  { id: "Furniture", label: "Furniture" },
  { id: "Electronics", label: "Electronics" },
  { id: "Shop Stock", label: "Shop Stock" },
  { id: "Industrial", label: "Industrial" },
];

export default function Home() {
  const navigate = useNavigate();

  // --------------------------------
  // FORM DATA
  // --------------------------------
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

  // --------------------------------
  // GET CURRENT LOCATION
  // --------------------------------
  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError(
        "Geolocation is not supported by your browser."
      );
      return;
    }

    setLocationLoading(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
          // --------------------------------
          // REVERSE GEOCODING
          // --------------------------------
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

          // --------------------------------
          // SAVE CURRENT LOCATION
          // --------------------------------
          setFormData((prev) => ({
            ...prev,

            pickup: readableAddress || data.display_name || "",

            pickupLocation: {
              address: readableAddress || data.display_name || "",
              city,
              state: address.state || "",
              pincode: address.postcode || "",
              latitude,
              longitude,
            },
          }));
        } catch (error) {
          console.error("Reverse geocoding error:", error);

          setLocationError(
            "Could not fetch your address."
          );
        } finally {
          setLocationLoading(false);
        }
      },

      // --------------------------------
      // GEOLOCATION ERROR
      // --------------------------------
      (error) => {
        console.error("Location error:", error);

        setLocationLoading(false);

        if (error.code === error.PERMISSION_DENIED) {
          setLocationError(
            "Location permission denied. Please allow location access."
          );
        } else if (error.code === error.TIMEOUT) {
          setLocationError(
            "Location request timed out."
          );
        } else {
          setLocationError(
            "Unable to detect your location."
          );
        }
      },

      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  // --------------------------------
  // AUTO FETCH LOCATION ON PAGE LOAD
  // --------------------------------
  useEffect(() => {
    getCurrentLocation();
  }, []);

  // --------------------------------
  // NORMAL INPUT CHANGE
  // --------------------------------
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // --------------------------------
  // SUBMIT
  // --------------------------------
  const handleSubmit = (e) => {
    e.preventDefault();

    // Make sure pickup location is selected
    if (
      !formData.pickupLocation ||
      !formData.pickupLocation.latitude ||
      !formData.pickupLocation.longitude
    ) {
      setLocationError(
        "Please select a pickup location from the suggestions."
      );
      return;
    }

    // Make sure drop location is selected
    if (
      !formData.dropLocation ||
      !formData.dropLocation.latitude ||
      !formData.dropLocation.longitude
    ) {
      setLocationError(
        "Please select a drop location from the suggestions."
      );
      return;
    }

    setLocationError("");

    navigate("/booking", {
      state: {
        bookingDetails: formData,
      },
    });
  };

  return (
    <main className="min-h-screen bg-surface font-body">

      {/* ========================================= */}
      {/* HERO */}
      {/* ========================================= */}

      <section className="bg-brand-black px-5 sm:px-8 pt-8 pb-7">
        <div className="max-w-6xl mx-auto">

          <p className="text-brand-yellow font-display font-semibold text-sm tracking-wide">
            Local goods, sorted
          </p>

          <h1 className="mt-2 max-w-xl text-white font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight">
            Move it in minutes,
            <br />
            not phone calls.
          </h1>

          <p className="mt-3 text-white/60 text-sm sm:text-base max-w-md">
            Find the right vehicle for your goods and book a local
            delivery without the hassle.
          </p>

        </div>
      </section>


      {/* ========================================= */}
      {/* MAP */}
      {/* ========================================= */}

      <section className="px-4 sm:px-6 mt-5">
        <div className="max-w-6xl mx-auto overflow-hidden rounded-3xl border border-black/5 shadow-lg">
          <LocationMap height="300px" />
        </div>
      </section>


      {/* ========================================= */}
      {/* BOOKING FORM */}
      {/* ========================================= */}

      <section className="px-4 sm:px-6 py-8">

        <div className="max-w-2xl mx-auto">

          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl shadow-xl shadow-black/5 border border-black/5 p-5 sm:p-7 space-y-6"
          >

            {/* ========================================= */}
            {/* ROUTE */}
            {/* ========================================= */}

            <div>

              <p className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
                Route
              </p>

              <div className="relative">

                {/* DOTTED LINE */}

                <div className="absolute left-[11px] top-6 bottom-6 w-[2px] border-l-2 border-dashed border-brand-yellow" />


                {/* ========================================= */}
                {/* PICKUP */}
                {/* ========================================= */}

                <div className="flex items-center gap-3 relative mb-3">

                  <span className="w-6 h-6 rounded-full bg-brand-black flex items-center justify-center shrink-0 z-10">
                    <span className="w-2 h-2 rounded-full bg-brand-yellow" />
                  </span>

                  <div className="flex-1 relative">

                    <LocationSearch
                      value={formData.pickup}
                      placeholder="Pickup address"
                      onChange={(location) => {

                        setFormData((prev) => ({
                          ...prev,

                          pickup: location.address,

                          pickupLocation: location,
                        }));

                        // Clear old error
                        setLocationError("");
                      }}
                    />


                    {/* ========================================= */}
                    {/* CURRENT LOCATION BUTTON */}
                    {/* ========================================= */}

                    <button
                      type="button"
                      onClick={getCurrentLocation}
                      disabled={locationLoading}
                      title="Use current location"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-black hover:text-brand-yellow transition z-10"
                    >

                      {locationLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <MapPin className="w-5 h-5" />
                      )}

                    </button>

                  </div>

                </div>


                {/* ========================================= */}
                {/* DROP */}
                {/* ========================================= */}

                <div className="flex items-center gap-3 relative">

                  <span className="w-6 h-6 rounded-full border-2 border-brand-black bg-white flex items-center justify-center shrink-0 z-10">
                    <span className="w-2 h-2 rounded-sm bg-brand-black" />
                  </span>

                  <div className="flex-1">

                    <LocationSearch
                      value={formData.drop}
                      placeholder="Drop address"
                      onChange={(location) => {

                        setFormData((prev) => ({
                          ...prev,

                          drop: location.address,

                          dropLocation: location,
                        }));

                        // Clear old error
                        setLocationError("");
                      }}
                    />

                  </div>

                </div>

              </div>


              {/* ========================================= */}
              {/* LOCATION ERROR */}
              {/* ========================================= */}

              {locationError && (
                <p className="mt-2 ml-9 text-xs text-danger">
                  {locationError}
                </p>
              )}

            </div>


            {/* ========================================= */}
            {/* CATEGORY */}
            {/* ========================================= */}

            <div>

              <p className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
                Goods category
              </p>

              <div className="flex flex-wrap gap-2">

                {CATEGORIES.map((category) => {

                  const selected =
                    formData.goodsCategory === category.id;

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
                      className={`px-4 py-2.5 rounded-full text-sm font-semibold transition-all ${
                        selected
                          ? "bg-brand-black text-white"
                          : "bg-surface-alt text-muted hover:bg-brand-black/10"
                      }`}
                    >
                      {category.label}
                    </button>
                  );

                })}

              </div>

            </div>


            {/* ========================================= */}
            {/* WEIGHT + FRAGILE */}
            {/* ========================================= */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">


              {/* ========================================= */}
              {/* WEIGHT */}
              {/* ========================================= */}

              <div>

                <p className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
                  Approx. weight
                </p>

                <div className="relative">

                  <input
                    type="number"
                    name="approxWeight"
                    required
                    min="1"
                    placeholder="e.g. 150"
                    value={formData.approxWeight}
                    onChange={handleChange}
                    className="w-full bg-surface-alt rounded-xl px-4 py-3.5 pr-14 text-sm font-medium outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/20 transition"
                  />

                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">
                    KG
                  </span>

                </div>

              </div>


              {/* ========================================= */}
              {/* FRAGILE */}
              {/* ========================================= */}

              <div>

                <p className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
                  Fragile goods
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      isFragile: !prev.isFragile,
                    }))
                  }
                  className={`w-full h-[50px] rounded-xl flex items-center justify-between px-4 transition ${
                    formData.isFragile
                      ? "bg-danger/10 border border-danger"
                      : "bg-surface-alt border border-transparent"
                  }`}
                >

                  <span
                    className={`text-sm font-semibold ${
                      formData.isFragile
                        ? "text-danger"
                        : "text-muted"
                    }`}
                  >
                    {formData.isFragile
                      ? "Yes, handle carefully"
                      : "No"}
                  </span>


                  <span
                    className={`w-11 h-6 rounded-full p-0.5 flex transition-colors ${
                      formData.isFragile
                        ? "bg-danger justify-end"
                        : "bg-black/15 justify-start"
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                  </span>

                </button>

              </div>

            </div>


            {/* ========================================= */}
            {/* SUBMIT */}
            {/* ========================================= */}

            <button
              type="submit"
              className="w-full bg-brand-yellow hover:brightness-95 active:scale-[0.99] text-brand-black font-display font-bold py-4 rounded-2xl flex items-center justify-center gap-2 text-base transition-all"
            >
              <Truck className="w-5 h-5" />
              Find vehicles
            </button>


            {/* ========================================= */}
            {/* FOOTER INFO */}
            {/* ========================================= */}

            <div className="flex items-center justify-center gap-2 text-muted text-xs font-medium pt-1">

              <Package className="w-4 h-4" />

              <span>
                Weight, type and fragility help us match the right vehicle.
              </span>

            </div>

          </form>

        </div>

      </section>

    </main>
  );
}