import crypto from 'crypto';
import {
  calculateDistanceKm,
  getVehicleOptionsWithFare,
} from '../utils/vehicleMatching.js';
import {
  createBooking,
  getBookingsByCustomer,
  getAvailableBookings,
  assignDriverToBooking,
  getBookingForDriverAction,
  updateBookingStatus,
  cancelBookingByCustomer,
  cancelBookingByAdmin,
  getBookingsByDriver,
  getBookingById,
  getBookingAccessById,
  getDriverCompletedTripsCount,
  getNearestVerifiedDrivers,
  markBookingPaymentPaid,
} from '../models/bookingModel.js';
import { findUserById } from '../models/userModel.js';
import { getDriverKycByDriverId } from '../models/kycModel.js';
import {
  getDriverRatingSummary,
  getRecentDriverReviews,
} from '../models/ratingModel.js';
import { dispatchNotification } from '../services/notificationService.js';
import {
  ensureUserReferralCode,
  deductUserReferralCredits,
  refundUserReferralCredits,
} from '../models/referralModel.js';

const VEHICLE_METADATA = {
  e_rickshaw: {
    label: 'E-Rickshaw',
    capacity: 'Up to 300 kg',
    image: '/images/vehicle-erickshaw.jpg',
  },
  tata_ace: {
    label: 'Tata Ace',
    capacity: 'Up to 750 kg',
    image: '/images/vehicle-tata-ace.jpg',
  },
  pickup_8ft: {
    label: '8ft Pickup Truck',
    capacity: 'Up to 1,500 kg',
    image: '/images/vehicle-pickup-8ft.jpg',
  },
};

const VALID_DRIVER_STATUS_TRANSITIONS = ['picked_up', 'delivered'];

const generateHandoverOtp = () => crypto.randomInt(1000, 10000).toString();

const verifyOtpConstantTime = (expectedOtp, providedOtp) => {
  if (typeof expectedOtp !== 'string' || typeof providedOtp !== 'string') {
    return false;
  }
  const cleanProvided = providedOtp.trim();
  const a = Buffer.from(expectedOtp, 'utf8');
  const b = Buffer.from(cleanProvided, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Drivers must NEVER receive customer handover OTPs
const sanitizeBookingForDriver = (booking) => {
  if (!booking) return booking;
  const { pickup_otp, delivery_otp, ...safeBooking } = booking;
  return {
    ...safeBooking,
    requires_pickup_otp: Boolean(pickup_otp),
    requires_delivery_otp: Boolean(delivery_otp),
  };
};

const areValidCoordinates = (lat1, lng1, lat2, lng2) => {
  return (
    Number.isFinite(lat1) &&
    Number.isFinite(lng1) &&
    Number.isFinite(lat2) &&
    Number.isFinite(lng2) &&
    lat1 >= -90 &&
    lat1 <= 90 &&
    lng1 >= -180 &&
    lng1 <= 180 &&
    lat2 >= -90 &&
    lat2 <= 90 &&
    lng2 >= -180 &&
    lng2 <= 180
  );
};

export const estimateFare = (req, res) => {
  const {
    approxWeight,
    isFragile,
    pickupLat,
    pickupLng,
    dropLat,
    dropLng,
  } = req.body || {};

  if (approxWeight === undefined || approxWeight === null) {
    return res.status(400).json({ message: 'approxWeight is required' });
  }

  const weight = Number(approxWeight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return res.status(400).json({ message: 'approxWeight must be a positive number' });
  }

  let distanceKm = null;
  const hasAnyCoord =
    pickupLat !== undefined ||
    pickupLng !== undefined ||
    dropLat !== undefined ||
    dropLng !== undefined;

  if (hasAnyCoord) {
    const pLat = Number(pickupLat);
    const pLng = Number(pickupLng);
    const dLat = Number(dropLat);
    const dLng = Number(dropLng);

    if (!areValidCoordinates(pLat, pLng, dLat, dLng)) {
      return res.status(400).json({ message: 'Invalid pickup or drop coordinates' });
    }

    distanceKm = calculateDistanceKm(pLat, pLng, dLat, dLng);
  }

  const vehicleOptions = getVehicleOptionsWithFare(
    weight,
    Boolean(isFragile),
    distanceKm
  );

  res.status(200).json({
    message: vehicleOptions.length
      ? 'Vehicle options fetched successfully'
      : 'No suitable vehicle found',
    distanceKm: vehicleOptions[0]?.distanceKm ?? distanceKm,
    vehicles: vehicleOptions,
  });
};

export const createNewBooking = async (req, res) => {
  const {
    pickupAddress,
    dropAddress,

    pickupLat,
    pickupLng,

    dropLat,
    dropLng,

    goodsCategory,
    approxWeight,
    isFragile,
    vehicleType,
    applyReferralCredit,
  } = req.body || {};

  const customerId = req.user.id;

  // --------------------------------------------------
  // REQUIRED FIELD VALIDATION
  // --------------------------------------------------

  if (
    !pickupAddress ||
    !dropAddress ||
    !goodsCategory ||
    !approxWeight ||
    !vehicleType
  ) {
    return res.status(400).json({
      message: 'Missing required booking fields',
    });
  }

  // Coordinates ko Number mein convert karo
  const pickupLatitude = Number(pickupLat);
  const pickupLongitude = Number(pickupLng);

  const dropLatitude = Number(dropLat);
  const dropLongitude = Number(dropLng);

  // --------------------------------------------------
  // COORDINATE VALIDATION
  // --------------------------------------------------

  if (
    !Number.isFinite(pickupLatitude) ||
    !Number.isFinite(pickupLongitude) ||
    !Number.isFinite(dropLatitude) ||
    !Number.isFinite(dropLongitude)
  ) {
    return res.status(400).json({
      message:
        'Valid pickup and drop coordinates are required',
    });
  }

  if (
    pickupLatitude < -90 ||
    pickupLatitude > 90 ||
    pickupLongitude < -180 ||
    pickupLongitude > 180 ||
    dropLatitude < -90 ||
    dropLatitude > 90 ||
    dropLongitude < -180 ||
    dropLongitude > 180
  ) {
    return res.status(400).json({
      message: 'Invalid location coordinates',
    });
  }

  // --------------------------------------------------
  // WEIGHT + FRAGILE
  // --------------------------------------------------

  const weight = Number(approxWeight);
  const fragile = Boolean(isFragile);

  if (!Number.isFinite(weight) || weight <= 0) {
    return res.status(400).json({
      message: 'Invalid weight',
    });
  }

  // --------------------------------------------------
  // DISTANCE + VEHICLE VALIDATION (SERVER-SIDE FARE)
  // --------------------------------------------------

  const distanceKm = calculateDistanceKm(
    pickupLatitude,
    pickupLongitude,
    dropLatitude,
    dropLongitude
  );

  const validOptions = getVehicleOptionsWithFare(
    weight,
    fragile,
    distanceKm
  );

  const selectedVehicle =
    validOptions.find(
      (v) => v.type === vehicleType
    );

  if (!selectedVehicle) {
    return res.status(400).json({
      message:
        'Selected vehicle is not valid for this booking',
    });
  }

  let referralDiscountApplied = 0;

  try {
    // ------------------------------------------------
    // OPTIONAL SERVER-SIDE REFERRAL CREDIT REDEMPTION
    // ------------------------------------------------

    let finalFare = selectedVehicle.estimatedFare;

    if (applyReferralCredit === true) {
      const creditProfile = await ensureUserReferralCode(customerId);
      const availableCredits = Number(creditProfile?.referral_credits) || 0;
      const maxDiscountable = Math.max(0, selectedVehicle.estimatedFare - 20);
      const requestedDiscount = Math.min(availableCredits, maxDiscountable);

      if (requestedDiscount > 0) {
        const deducted = await deductUserReferralCredits(customerId, requestedDiscount);
        if (deducted) {
          referralDiscountApplied = requestedDiscount;
          finalFare = selectedVehicle.estimatedFare - referralDiscountApplied;
        }
      }
    }

    // ------------------------------------------------
    // CREATE BOOKING
    // ------------------------------------------------

    const booking = await createBooking({
      customerId,

      pickupAddress,
      dropAddress,

      pickupLat: pickupLatitude,
      pickupLng: pickupLongitude,

      dropLat: dropLatitude,
      dropLng: dropLongitude,

      goodsCategory,

      approxWeight: weight,

      isFragile: fragile,

      vehicleType:
        selectedVehicle.type,

      estimatedFare: finalFare,

      pickupOtp: generateHandoverOtp(),
      deliveryOtp: generateHandoverOtp(),
      referralDiscount: referralDiscountApplied,
    });

    // ------------------------------------------------
    // SOCKET
    // ------------------------------------------------

    const io = req.app.get('io');

    if (!io) {
      console.error(
        'Socket.IO instance not available'
      );
    } else {
      // ----------------------------------------------
      // FIND NEAREST VERIFIED DRIVERS
      // ----------------------------------------------

      const nearbyDrivers =
        await getNearestVerifiedDrivers(
          pickupLatitude,
          pickupLongitude,
          5
        );

      console.log(
        `🚚 Found ${nearbyDrivers.length} nearby drivers for booking #${booking.id}`
      );

      // ----------------------------------------------
      // SEND ONLY TO NEARBY DRIVERS (WITHOUT OTPs)
      // ----------------------------------------------

      const driverSafeBooking = sanitizeBookingForDriver(booking);

      for (const driver of nearbyDrivers) {
        io.to(`user-${driver.id}`).emit(
          'new-booking',
          {
            ...driverSafeBooking,

            distance_km:
              Number(driver.distance_km),
          }
        );

        console.log(
          `📦 Booking #${booking.id} sent to driver ${driver.id} (${Number(
            driver.distance_km
          ).toFixed(2)} km)`
        );

        void dispatchNotification({
          io,
          userId: driver.id,
          bookingId: booking.id,
          eventType: 'new_booking_nearby',
          title: `New ${booking.vehicle_type} load nearby (₹${booking.estimated_fare})`,
          body: `${Number(driver.distance_km).toFixed(1)} km away • ${booking.pickup_address} → ${booking.drop_address}`,
          targetUrl: '/dashboard/driver',
        });
      }
    }

    // ------------------------------------------------
    // RESPONSE
    // ------------------------------------------------

    return res.status(201).json({
      message:
        'Booking created successfully',

      booking,
    });

  } catch (error) {
    if (referralDiscountApplied > 0) {
      await refundUserReferralCredits(customerId, referralDiscountApplied).catch(() => {});
    }

    console.error(
      'Create Booking Error:',
      error
    );

    return res.status(500).json({
      message:
        'Server error creating booking',
    });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    const bookings = await getBookingsByCustomer(req.user.id);
    res.status(200).json({ bookings });
  } catch (error) {
    console.error('Get Bookings Error:', error);
    res.status(500).json({ message: 'Server error fetching bookings' });
  }
};


export const getBookingByIdController = async (req, res) => {
  const bookingId = req.params.id;
  const customerId = req.user.id;

  try {
    const booking = await getBookingById(
      bookingId,
      customerId
    );

    if (!booking) {
      return res.status(404).json({
        message: 'Booking not found',
      });
    }

    let driver = null;

    if (booking.driver_id) {
      driver = await findUserById(booking.driver_id);
    }

    res.status(200).json({
      booking: {
        ...booking,

        driver: driver
          ? {
              name: driver.name,
              phone: driver.phone,
            }
          : null,
      },
    });
  } catch (error) {
    console.error('Get Booking By ID Error:', error);

    res.status(500).json({
      message: 'Server error fetching booking',
    });
  }
};

export const getBookingDriverProfile = async (req, res) => {
  const bookingId = req.params.id;

  try {
    const bookingAccess = await getBookingAccessById(bookingId);

    if (!bookingAccess) {
      return res.status(404).json({
        message: 'Booking not found',
      });
    }

    const isOwner = Number(bookingAccess.customer_id) === Number(req.user.id);
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: 'You are not authorized to view this driver profile',
      });
    }

    if (!bookingAccess.driver_id) {
      return res.status(404).json({
        message: 'No driver has been assigned to this booking yet',
      });
    }

    const [driverUser, kycInfo, ratingSummary, completedTrips, recentReviews] =
      await Promise.all([
        findUserById(bookingAccess.driver_id),
        getDriverKycByDriverId(bookingAccess.driver_id).catch(() => null),
        getDriverRatingSummary(bookingAccess.driver_id).catch(() => ({
          rating_count: 0,
          avg_rating: 0,
        })),
        getDriverCompletedTripsCount(bookingAccess.driver_id).catch(() => 0),
        getRecentDriverReviews(bookingAccess.driver_id, 3).catch(() => []),
      ]);

    if (!driverUser) {
      return res.status(404).json({
        message: 'Driver profile not found',
      });
    }

    const resolvedVehicleType =
      kycInfo?.vehicle_type || bookingAccess.vehicle_type || 'tata_ace';
    const vehicleMeta = VEHICLE_METADATA[resolvedVehicleType] || {
      label: String(resolvedVehicleType).replace(/_/g, ' '),
      capacity: 'Commercial mini-truck',
      image: '/images/vehicle-tata-ace.jpg',
    };

    return res.status(200).json({
      booking: {
        id: bookingAccess.id,
        status: bookingAccess.status,
        vehicle_type: bookingAccess.vehicle_type,
      },
      driver: {
        id: driverUser.id,
        name: driverUser.name,
        phone: driverUser.phone || null,
        isVerified: Boolean(driverUser.is_verified),
        verificationStatus: driverUser.verification_status || (driverUser.is_verified ? 'approved' : 'pending'),
        memberSince: driverUser.created_at || null,
        avgRating: Number(ratingSummary?.avg_rating) || 0,
        ratingCount: Number(ratingSummary?.rating_count) || 0,
        completedTrips: Number(completedTrips) || 0,
        vehicle: {
          type: resolvedVehicleType,
          label: vehicleMeta.label,
          capacity: vehicleMeta.capacity,
          number: kycInfo?.vehicle_number || null,
          image: vehicleMeta.image,
        },
        recentReviews: Array.isArray(recentReviews) ? recentReviews : [],
      },
    });
  } catch (error) {
    console.error('Get Booking Driver Profile Error:', error);
    return res.status(500).json({
      message: 'Server error fetching driver profile',
    });
  }
};
export const getAvailableBookingsForDrivers = async (req, res) => {
  try {
    const bookings = await getAvailableBookings();
    res.status(200).json({
      bookings: bookings.map(sanitizeBookingForDriver),
    });
  } catch (error) {
    console.error('Get Available Bookings Error:', error);
    res.status(500).json({ message: 'Server error fetching available bookings' });
  }
};

export const acceptBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const driverId = req.user.id;

    const booking = await assignDriverToBooking(
      bookingId,
      driverId
    );

    if (!booking) {
      return res.status(409).json({
        message:
          'Ride is no longer available or you already have an active ride.',
      });
    }

    const driver = await findUserById(driverId);

    const io = req.app.get('io');

    if (io) {
      // Dusre drivers ke available list se booking remove
      io.to('drivers').emit('booking-taken', {
        bookingId: booking.id,
      });

      // Customer ko immediately batao (customer receives pickup_otp)
      io.to(`user-${booking.customer_id}`).emit(
        'booking-accepted',
        {
          ...booking,
          driver: driver
            ? {
                name: driver.name,
                phone: driver.phone,
                latitude: driver.latitude,
                longitude: driver.longitude,
              }
            : null,
        }
      );
    }

    void dispatchNotification({
      io,
      userId: booking.customer_id,
      bookingId: booking.id,
      eventType: 'driver_assigned',
      title: `Driver assigned to Booking #${booking.id}`,
      body: `${driver?.name || 'Your MiniLoad driver'} accepted your ${booking.vehicle_type} request and is heading to pickup.`,
      targetUrl: `/tracking/${booking.id}`,
    });

    return res.json({
      message: 'Booking accepted successfully',
      booking: {
        ...sanitizeBookingForDriver(booking),
        driver: driver
          ? {
              name: driver.name,
              phone: driver.phone,
              latitude: driver.latitude,
              longitude: driver.longitude,
            }
          : null,
      },
    });

  } catch (error) {
    console.error(
      'Accept Booking Error:',
      error
    );

    return res.status(500).json({
      message: 'Server error accepting booking',
    });
  }
};

export const updateStatus = async (req, res) => {
  const bookingId = req.params.id;
  const driverId = req.user.id;
  const { status, otp } = req.body || {};

  if (!VALID_DRIVER_STATUS_TRANSITIONS.includes(status)) {
    return res.status(400).json({
      message: `status must be one of: ${VALID_DRIVER_STATUS_TRANSITIONS.join(', ')}`,
    });
  }

  try {
    const existingBooking = await getBookingForDriverAction(bookingId, driverId);
    if (!existingBooking) {
      return res.status(404).json({
        message: 'Booking not found or not assigned to you.',
      });
    }

    const validTransition =
      (existingBooking.status === 'accepted' && status === 'picked_up') ||
      (existingBooking.status === 'picked_up' && status === 'delivered');

    if (!validTransition) {
      return res.status(409).json({
        message:
          'Invalid status transition. Follow: accepted -> picked_up -> delivered.',
      });
    }

    const expectedOtp =
      status === 'picked_up'
        ? existingBooking.pickup_otp
        : existingBooking.delivery_otp;

    if (expectedOtp) {
      if (typeof otp !== 'string' || !/^\d{4}$/.test(otp.trim())) {
        return res.status(400).json({
          message:
            status === 'picked_up'
              ? 'Please enter the 4-digit Pickup OTP provided by the customer.'
              : 'Please enter the 4-digit Delivery OTP provided by the customer.',
        });
      }

      if (!verifyOtpConstantTime(expectedOtp, otp)) {
        return res.status(400).json({
          message:
            status === 'picked_up'
              ? 'Invalid Pickup OTP. Please confirm the 4-digit code with the customer.'
              : 'Invalid Delivery OTP. Please confirm the 4-digit code with the customer.',
        });
      }
    }

    const booking = await updateBookingStatus(bookingId, driverId, status);
    if (!booking) {
      return res.status(409).json({
        message:
          'Invalid status transition or booking is not assigned to you. Follow: accepted -> picked_up -> delivered.',
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`user-${booking.customer_id}`).emit('booking-status-updated', booking);
    }

    if (status === 'picked_up') {
      void dispatchNotification({
        io,
        userId: booking.customer_id,
        bookingId: booking.id,
        eventType: 'goods_picked_up',
        title: `Goods picked up — Booking #${booking.id}`,
        body: `Your cargo is loaded and on the way to ${booking.drop_address}.`,
        targetUrl: `/tracking/${booking.id}`,
      });
    } else if (status === 'delivered') {
      void dispatchNotification({
        io,
        userId: booking.customer_id,
        bookingId: booking.id,
        eventType: 'goods_delivered',
        title: `Delivery completed — Booking #${booking.id}`,
        body: `Your shipment reached ${booking.drop_address}. Complete payment or rate your driver.`,
        targetUrl: `/tracking/${booking.id}`,
      });
    }

    res.status(200).json({
      message: 'Status updated',
      booking: sanitizeBookingForDriver(booking),
    });
  } catch (error) {
    console.error('Update Status Error:', error);
    res.status(500).json({ message: 'Server error updating status' });
  }
};

export const cancelBooking = async (req, res) => {
  const bookingId = req.params.id;

  try {
    const booking =
      req.user.role === 'admin'
        ? await cancelBookingByAdmin(bookingId)
        : await cancelBookingByCustomer(bookingId, req.user.id);

    if (!booking) {
      return res.status(409).json({
        message:
          'Booking cannot be cancelled. Only pending or accepted bookings can be cancelled.',
      });
    }

    const refundedCredit = Number(booking.referral_discount) || 0;
    if (refundedCredit > 0) {
      await refundUserReferralCredits(booking.customer_id, refundedCredit).catch(() => {});
    }

    const io = req.app.get('io');
    if (io) {
      io.to('drivers').emit('booking-taken', {
        bookingId: booking.id,
      });

      if (booking.driver_id) {
        io.to(`user-${booking.driver_id}`).emit(
          'booking-cancelled',
          sanitizeBookingForDriver(booking)
        );
      }

      io.to(`user-${booking.customer_id}`).emit('booking-status-updated', booking);
    }

    if (booking.driver_id) {
      void dispatchNotification({
        io,
        userId: booking.driver_id,
        bookingId: booking.id,
        eventType: 'booking_cancelled',
        title: `Booking #${booking.id} cancelled`,
        body: 'This assigned ride was cancelled. You are now available to accept new loads.',
        targetUrl: '/dashboard/driver',
      });
    }

    void dispatchNotification({
      io,
      userId: booking.customer_id,
      bookingId: booking.id,
      eventType: 'booking_cancelled',
      title: `Booking #${booking.id} cancelled`,
      body:
        req.user.role === 'admin'
          ? `Booking #${booking.id} was cancelled by MiniLoad support.`
          : `Your booking #${booking.id} has been cancelled.`,
      targetUrl: '/dashboard/user',
    });

    return res.status(200).json({
      message: 'Booking cancelled successfully',
      booking,
    });
  } catch (error) {
    console.error('Cancel Booking Error:', error);
    return res.status(500).json({
      message: 'Server error cancelling booking',
    });
  }
};

export const getMyDriverBookings = async (req, res) => {
  try {
    const bookings = await getBookingsByDriver(req.user.id);
    res.status(200).json({
      bookings: bookings.map(sanitizeBookingForDriver),
    });
  } catch (error) {
    console.error('Get Driver Bookings Error:', error);
    res.status(500).json({ message: 'Server error fetching bookings' });
  }
};


// --------------------------------------------------
// MARK PAYMENT AS PAID
// --------------------------------------------------

export const markPaymentPaid = async (
  req,
  res
) => {
  try {
    const bookingId = req.params.id;
    const driverId = req.user.id;

    const {
      paymentMethod,
    } = req.body || {};

    // ----------------------------------------------
    // VALIDATE PAYMENT METHOD
    // ----------------------------------------------

    if (
      ![
        'cash',
        'upi',
        'online',
      ].includes(paymentMethod)
    ) {
      return res.status(400).json({
        message:
          'Invalid payment method. Use cash, upi or online.',
      });
    }

    // ----------------------------------------------
    // MARK PAYMENT PAID
    // ----------------------------------------------

    const booking =
      await markBookingPaymentPaid(
        bookingId,
        driverId,
        paymentMethod
      );

    if (!booking) {
      return res.status(409).json({
        message:
          'Payment cannot be completed. Check delivery and payment status.',
      });
    }

    // ----------------------------------------------
    // SOCKET -> CUSTOMER
    // ----------------------------------------------

    const io =
      req.app.get('io');

    if (io) {
      io.to(
        `user-${booking.customer_id}`
      ).emit(
        'payment-completed',
        {
          bookingId: booking.id,

          paymentStatus:
            booking.payment_status,

          paymentMethod:
            booking.payment_method,

          paidAt:
            booking.paid_at,
        }
      );
    }

    void dispatchNotification({
      io,
      userId: booking.customer_id,
      bookingId: booking.id,
      eventType: 'payment_verified',
      title: `Payment confirmed — Booking #${booking.id}`,
      body: `₹${booking.estimated_fare} via ${String(booking.payment_method || paymentMethod).toUpperCase()} has been confirmed by your driver.`,
      targetUrl: `/tracking/${booking.id}`,
    });

    return res.json({
      message:
        'Payment marked as received successfully.',

      booking,
    });

  } catch (error) {

    console.error(
      'Mark Payment Error:',
      error
    );

    return res.status(500).json({
      message:
        'Server error processing payment.',
    });
  }
};