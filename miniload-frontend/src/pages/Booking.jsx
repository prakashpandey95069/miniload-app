import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  MapPin,
  Navigation,
  Gift,
  CalendarClock,
} from 'lucide-react';

import {
  estimateFare,
  createBooking,
} from '../services/bookingService';
import { fetchMyReferrals } from '../services/referralService';

const VEHICLE_IMAGES = {
  e_rickshaw: '/images/vehicle-erickshaw.jpg',
  tata_ace: '/images/vehicle-tata-ace.jpg',
  pickup_8ft: '/images/vehicle-pickup-8ft.jpg',
};

export default function Booking() {
  const location = useLocation();
  const navigate = useNavigate();

  // --------------------------------------------------
  // BOOKING DETAILS
  // --------------------------------------------------

  const bookingDetails =
    location.state?.bookingDetails;

  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicle, setSelectedVehicle] =
    useState(null);
  const [routeDistanceKm, setRouteDistanceKm] =
    useState(null);

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] =
    useState(false);

  const [error, setError] = useState('');
  const [availableCredits, setAvailableCredits] = useState(0);
  const [useReferralCredit, setUseReferralCredit] = useState(true);

  // --------------------------------------------------
  // LOCATION VALIDATION
  // --------------------------------------------------

  const isValidLocation = (locationData) => {
    if (!locationData) return false;

    const latitude = Number(
      locationData.latitude
    );

    const longitude = Number(
      locationData.longitude
    );

    return (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    );
  };

  // --------------------------------------------------
  // REDIRECT IF NO BOOKING DATA
  // --------------------------------------------------

  useEffect(() => {
    if (!bookingDetails) {
      navigate('/', {
        replace: true,
      });
    }
  }, [bookingDetails, navigate]);

  useEffect(() => {
    let mounted = true;
    fetchMyReferrals()
      .then((res) => {
        if (mounted) {
          const credits = Number(res?.availableCredits) || 0;
          setAvailableCredits(credits);
          setUseReferralCredit(credits > 0);
        }
      })
      .catch(() => {
        // Non-blocking if referral balance fails to load
      });
    return () => {
      mounted = false;
    };
  }, []);

  // --------------------------------------------------
  // FETCH VEHICLES
  // --------------------------------------------------

  useEffect(() => {
    if (!bookingDetails) return;

    const fetchVehicles = async () => {
      setLoading(true);
      setError('');

      try {
        // --------------------------------------------
        // BASIC DATA VALIDATION
        // --------------------------------------------

        if (
          !bookingDetails.pickup ||
          !bookingDetails.drop
        ) {
          throw new Error(
            'Pickup and drop locations are required.'
          );
        }

        if (
          !isValidLocation(
            bookingDetails.pickupLocation
          ) ||
          !isValidLocation(
            bookingDetails.dropLocation
          )
        ) {
          throw new Error(
            'Please select pickup and drop locations from the suggestions so their coordinates are available.'
          );
        }

        // --------------------------------------------
        // GET VEHICLES
        // --------------------------------------------

        const data = await estimateFare({
          approxWeight:
            bookingDetails.approxWeight,

          isFragile:
            bookingDetails.isFragile,

          pickupLat:
            bookingDetails.pickupLocation?.latitude,

          pickupLng:
            bookingDetails.pickupLocation?.longitude,

          dropLat:
            bookingDetails.dropLocation?.latitude,

          dropLng:
            bookingDetails.dropLocation?.longitude,

          stops: Array.isArray(bookingDetails.stops)
            ? bookingDetails.stops
            : [],
        });

        const availableVehicles = data.vehicles || [];
        setVehicles(availableVehicles);
        setRouteDistanceKm(
          Number.isFinite(Number(data.distanceKm))
            ? Number(data.distanceKm)
            : availableVehicles[0]?.distanceKm ?? null
        );

        if (bookingDetails.vehicleType) {
          const preferred = availableVehicles.find(
            (v) => v.type === bookingDetails.vehicleType
          );
          if (preferred) {
            setSelectedVehicle(preferred);
          }
        }

      } catch (err) {
        setVehicles([]);

        setError(
          err.message ||
            'Failed to find suitable vehicles.'
        );
      } finally {
        setLoading(false);
      }
    };

    fetchVehicles();
  }, [bookingDetails]);

  // --------------------------------------------------
  // CONFIRM BOOKING
  // --------------------------------------------------

  const handleConfirmBooking = async () => {
    if (confirming) return;

    if (!selectedVehicle) {
      setError(
        'Please select a vehicle first.'
      );
      return;
    }

    // ----------------------------------------------
    // VALIDATE LOCATIONS AGAIN
    // ----------------------------------------------

    if (
      !isValidLocation(
        bookingDetails?.pickupLocation
      ) ||
      !isValidLocation(
        bookingDetails?.dropLocation
      )
    ) {
      setError(
        'Valid pickup and drop coordinates are required. Please go back and select both locations again.'
      );

      return;
    }

    setConfirming(true);
    setError('');

    try {
      // --------------------------------------------
      // CREATE BOOKING
      // IMPORTANT:
      // bookingService expects pickup/drop,
      // NOT pickupAddress/dropAddress.
      // --------------------------------------------

      const bookingPayload = {
        pickup:
          bookingDetails.pickup,

        drop:
          bookingDetails.drop,

        pickupLocation:
          bookingDetails.pickupLocation,

        dropLocation:
          bookingDetails.dropLocation,

        goodsCategory:
          bookingDetails.goodsCategory,

        approxWeight:
          bookingDetails.approxWeight,

        isFragile:
          Boolean(
            bookingDetails.isFragile
          ),

        vehicleType:
          selectedVehicle.type,

        applyReferralCredit:
          availableCredits > 0 && useReferralCredit,

        scheduledAt:
          bookingDetails.scheduledAt || null,

        stops: Array.isArray(bookingDetails.stops)
          ? bookingDetails.stops
          : [],
      };

      console.log(
        'Creating booking:',
        bookingPayload
      );

      const data =
        await createBooking(
          bookingPayload
        );

      if (!data?.booking?.id) {
        throw new Error(
          'Booking was created but booking ID was not returned.'
        );
      }

      // --------------------------------------------
      // GO TO TRACKING
      // --------------------------------------------

      navigate(
        `/tracking/${data.booking.id}`,
        {
          replace: true,

          state: {
            booking: {
              ...data.booking,
              vehicle:
                selectedVehicle,
            },
          },
        }
      );

    } catch (err) {
      console.error(
        'Booking creation error:',
        err
      );

      setError(
        err.message ||
          'Failed to create booking.'
      );

    } finally {
      setConfirming(false);
    }
  };

  // --------------------------------------------------
  // NO BOOKING DETAILS
  // --------------------------------------------------

  if (!bookingDetails) {
    return null;
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="min-h-dvh bg-surface font-body pb-[calc(12rem+env(safe-area-inset-bottom))] md:pb-36">

      {/* ========================================= */}
      {/* HEADER */}
      {/* ========================================= */}

      <div className="bg-brand-black px-6 pt-6 pb-8">

        <p className="text-brand-yellow font-display font-semibold text-sm tracking-wide">
          Step 2 of 3
        </p>

        <h1 className="text-white font-display font-extrabold text-2xl mt-1">
          Choose your ride
        </h1>

        <p className="text-gray-400 text-xs mt-2">
          Select a vehicle suitable for your goods.
        </p>

      </div>

      <div className="px-4 -mt-3 relative z-10 max-w-lg mx-auto space-y-4">

        {/* ======================================= */}
        {/* TRIP SUMMARY */}
        {/* ======================================= */}

        <div className="bg-white rounded-2xl shadow-lg shadow-black/5 p-4">

          <div className="flex items-start gap-3">

            <div className="w-8 h-8 rounded-full bg-brand-yellow flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-brand-black" />
            </div>

            <div className="min-w-0">

              <p className="text-xs text-muted mb-1">
                Pickup
              </p>

              <p className="font-semibold text-brand-black text-sm">
                {bookingDetails.pickup}
              </p>

            </div>

          </div>

          {Array.isArray(bookingDetails.stops) &&
            bookingDetails.stops.map((stop, idx) => (
              <React.Fragment key={`booking-stop-${idx}`}>
                <div className="border-l-2 border-dashed border-surface-alt ml-4 h-4" />
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-brand-yellow/25 border border-brand-yellow text-brand-black font-display font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted mb-0.5">
                      Stop {idx + 1}
                    </p>
                    <p className="font-semibold text-brand-black text-sm">
                      {stop.address}
                    </p>
                  </div>
                </div>
              </React.Fragment>
            ))}

          <div className="border-l-2 border-dashed border-surface-alt ml-4 h-4" />

          <div className="flex items-start gap-3">

            <div className="w-8 h-8 rounded-full bg-brand-black flex items-center justify-center shrink-0">
              <Navigation className="w-4 h-4 text-white" />
            </div>

            <div className="min-w-0">

              <p className="text-xs text-muted mb-1">
                Drop
              </p>

              <p className="font-semibold text-brand-black text-sm">
                {bookingDetails.drop}
              </p>

            </div>

          </div>

          {bookingDetails.scheduledAt && (
            <div className="mt-3 pt-3 border-t border-surface-alt flex items-center gap-2 text-xs font-semibold text-brand-black">
              <CalendarClock className="w-4 h-4 text-brand-yellow shrink-0" />
              <span>
                Scheduled for{' '}
                {new Date(bookingDetails.scheduledAt).toLocaleString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          )}

          {/* DETAILS */}

          <div className="flex items-center gap-x-2.5 gap-y-1 mt-4 pt-3 border-t border-surface-alt text-muted text-xs flex-wrap tabular-nums">
            <span className="font-semibold text-brand-black">
              {bookingDetails.goodsCategory}
            </span>
            <span aria-hidden="true">·</span>
            <span>{bookingDetails.approxWeight} kg</span>
            {routeDistanceKm !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-brand-black">
                  ~{routeDistanceKm} km route
                </span>
              </>
            )}
            {Array.isArray(bookingDetails.stops) && bookingDetails.stops.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-brand-black">
                  {bookingDetails.stops.length} extra {bookingDetails.stops.length === 1 ? 'stop' : 'stops'}
                </span>
              </>
            )}
            {bookingDetails.isFragile && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-danger">
                  Fragile handling
                </span>
              </>
            )}
          </div>

        </div>

        {/* ======================================= */}
        {/* LOCATION WARNING */}
        {/* ======================================= */}

        {bookingDetails.pickupLocation &&
          bookingDetails.dropLocation &&
          isValidLocation(
            bookingDetails.pickupLocation
          ) &&
          isValidLocation(
            bookingDetails.dropLocation
          ) && (
            <div className="bg-success/10 border border-success/20 rounded-2xl p-3 text-success text-xs flex items-center gap-2">

              <CheckCircle2 className="w-4 h-4 shrink-0" />

              Pickup and drop locations verified.

            </div>
          )}

        {/* ======================================= */}
        {/* LOADING */}
        {/* ======================================= */}

        {loading && (
          <div className="text-center py-10">

            <Loader2 className="w-7 h-7 text-brand-black animate-spin mx-auto mb-2" />

            <p className="text-muted text-sm">
              Finding suitable vehicles...
            </p>

          </div>
        )}

        {/* ======================================= */}
        {/* ERROR */}
        {/* ======================================= */}

        {error && (
          <div className="bg-danger/10 border border-danger/20 rounded-2xl p-4 flex items-start gap-2 text-danger text-sm">

            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />

            <span>
              {error}
            </span>

          </div>
        )}

        {/* ======================================= */}
        {/* NO VEHICLE */}
        {/* ======================================= */}

        {!loading &&
          !error &&
          vehicles.length === 0 && (
            <div className="bg-white rounded-2xl p-6 text-center">

              <p className="font-display font-bold text-brand-black">
                No suitable vehicle found
              </p>

              <p className="text-sm text-muted mt-1">
                Try changing the weight or goods details.
              </p>

            </div>
          )}

        {/* ======================================= */}
        {/* VEHICLES */}
        {/* ======================================= */}

        {!loading &&
          vehicles.length > 0 && (

            <div className="space-y-3">

              <h3 className="font-display font-bold text-brand-black">
                Available vehicles
              </h3>

              {vehicles.map((v) => {

                const isSelected =
                  selectedVehicle?.type ===
                  v.type;

                return (
                  <button
                    type="button"
                    key={v.type}
                    onClick={() =>
                      setSelectedVehicle(v)
                    }
                    disabled={confirming}
                    className={`w-full text-left p-4 rounded-2xl border-2 flex items-center justify-between transition-all disabled:opacity-60 ${
                      isSelected
                        ? 'border-brand-yellow bg-brand-yellow/10'
                        : 'border-surface-alt bg-white hover:border-brand-black/20'
                    }`}
                  >

                    <div className="flex items-center gap-3.5 min-w-0">
                      {VEHICLE_IMAGES[v.type] && (
                        <div className="w-20 h-15 rounded-xl bg-[#FAF6EE] overflow-hidden shrink-0 border border-black/5">
                          <img
                            src={VEHICLE_IMAGES[v.type]}
                            alt={v.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      )}

                      <div className="min-w-0">

                        <h3 className="font-display font-bold text-brand-black">
                          {v.name}
                        </h3>

                        <p className="text-xs text-muted mt-0.5 tabular-nums">
                          Up to {v.maxWeight} kg
                          {v.distanceKm ? ` · ${v.distanceKm} km` : ''}
                        </p>

                        {v.fareBreakdown && (
                          <p className="text-[11px] text-muted mt-1 tabular-nums leading-snug">
                            Base ₹{v.fareBreakdown.baseFare} + Dist ₹{v.fareBreakdown.distanceCharge} + Load ₹{v.fareBreakdown.weightCharge}
                            {v.fareBreakdown.multiStopCharge > 0
                              ? ` + Stops ₹${v.fareBreakdown.multiStopCharge}`
                              : ''}
                            {v.fareBreakdown.fragileCharge > 0
                              ? ` + Fragile ₹${v.fareBreakdown.fragileCharge}`
                              : ''}
                          </p>
                        )}

                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 pl-2">

                      <span className="font-display font-extrabold text-brand-black text-lg tabular-nums">
                        ₹{v.estimatedFare}
                      </span>

                      {isSelected && (
                        <CheckCircle2 className="text-brand-black w-5 h-5" />
                      )}

                    </div>

                  </button>
                );
              })}

            </div>
          )}

        {/* ======================================= */}
        {/* REFERRAL CREDIT REDEMPTION */}
        {/* ======================================= */}

        {!loading && availableCredits > 0 && selectedVehicle && (
          (() => {
            const discountPreview = useReferralCredit
              ? Math.min(availableCredits, Math.max(0, selectedVehicle.estimatedFare - 20))
              : 0;
            const payablePreview = selectedVehicle.estimatedFare - discountPreview;

            return (
              <div className="bg-white rounded-2xl border border-black/10 p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-brand-yellow/25 text-brand-black flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-brand-black">
                      Apply Referral Credit (₹{availableCredits} available)
                    </p>
                    <p className="text-xs text-muted mt-0.5 tabular-nums">
                      {useReferralCredit && discountPreview > 0
                        ? `Saves ₹${discountPreview} · Payable fare ₹${payablePreview}`
                        : `Toggle on to save up to ₹${Math.min(availableCredits, Math.max(0, selectedVehicle.estimatedFare - 20))} on this booking`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={useReferralCredit}
                  aria-label="Apply referral credit"
                  onClick={() => setUseReferralCredit((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2 dark:focus:ring-offset-[#14161D] ${
                    useReferralCredit
                      ? 'bg-brand-black border-brand-black dark:bg-brand-yellow/25 dark:border-brand-yellow'
                      : 'bg-surface-alt border-black/15 dark:bg-surface-alt dark:border-white/25'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform ${
                      useReferralCredit
                        ? 'translate-x-5 bg-brand-yellow'
                        : 'translate-x-1 bg-white border border-black/15 dark:bg-white/85 dark:border-transparent'
                    }`}
                  />
                </button>
              </div>
            );
          })()
        )}

      </div>

      {/* ========================================= */}
      {/* STICKY CTA */}
      {/* ========================================= */}

      <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 left-0 right-0 bg-white/95 dark:bg-[#14161D]/95 backdrop-blur border-t border-surface-alt px-4 pt-3 pb-3 md:pb-[calc(1rem+env(safe-area-inset-bottom))] z-[1140] shadow-[0_-6px_24px_rgba(0,0,0,0.08)]">

        <button
          onClick={handleConfirmBooking}
          disabled={
            !selectedVehicle ||
            confirming ||
            loading ||
            !isValidLocation(
              bookingDetails.pickupLocation
            ) ||
            !isValidLocation(
              bookingDetails.dropLocation
            )
          }
          className="w-full max-w-lg mx-auto flex bg-brand-yellow disabled:opacity-40 disabled:cursor-not-allowed text-brand-black font-display font-bold py-4 rounded-2xl items-center justify-center gap-2 text-base"
        >

          {confirming ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Creating booking...
            </>
          ) : (
            <>
              <ShieldCheck className="w-5 h-5" />
              {selectedVehicle && availableCredits > 0 && useReferralCredit
                ? `Confirm & search driver · ₹${
                    selectedVehicle.estimatedFare -
                    Math.min(availableCredits, Math.max(0, selectedVehicle.estimatedFare - 20))
                  }`
                : 'Confirm & search driver'}
            </>
          )}

        </button>

        <p className="text-[11px] text-muted text-center mt-2">
          Your booking will be sent to nearby verified drivers.
        </p>

      </div>

    </div>
  );
}