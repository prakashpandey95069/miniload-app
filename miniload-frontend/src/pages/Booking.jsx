import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  MapPin,
  Navigation,
} from 'lucide-react';

import {
  estimateFare,
  createBooking,
} from '../services/bookingService';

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

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] =
    useState(false);

  const [error, setError] = useState('');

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
        });

        setVehicles(
          data.vehicles || []
        );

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
    <div className="min-h-screen bg-surface font-body pb-32">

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

          {/* DETAILS */}

          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-surface-alt text-muted text-xs flex-wrap">

            <span className="bg-surface-alt px-2.5 py-1 rounded-full font-semibold">
              {bookingDetails.goodsCategory}
            </span>

            <span className="bg-surface-alt px-2.5 py-1 rounded-full font-semibold">
              {bookingDetails.approxWeight} kg
            </span>

            {bookingDetails.isFragile && (
              <span className="bg-danger/10 text-danger px-2.5 py-1 rounded-full font-semibold">
                Fragile
              </span>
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

                    <div>

                      <h3 className="font-display font-bold text-brand-black">
                        {v.name}
                      </h3>

                      <p className="text-xs text-muted mt-0.5">
                        Up to {v.maxWeight} kg
                      </p>

                      {v.estimatedFare && (
                        <p className="text-xs text-muted mt-1">
                          Estimated fare
                        </p>
                      )}

                    </div>

                    <div className="flex items-center gap-3">

                      <span className="font-display font-extrabold text-brand-black text-lg">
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

      </div>

      {/* ========================================= */}
      {/* STICKY CTA */}
      {/* ========================================= */}

      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-surface-alt p-4 z-20">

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
              Confirm & search driver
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