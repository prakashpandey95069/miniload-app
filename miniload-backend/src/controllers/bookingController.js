import crypto from 'crypto';
import {
  calculateDistanceKm,
  calculateMultiStopDistanceKm,
  calculateStraightDistanceKm,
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
  getBookingByIdAny,
  getBookingAccessById,
  getDriverCompletedTripsCount,
  getNearestVerifiedDrivers,
  markBookingPaymentPaid,
  updateBookingRefundStatus,
  setBookingShareToken,
  clearBookingShareToken,
  getBookingByShareToken,
  createSosAlert,
  getAdminUserIds,
  getDriverShiftGoal,
  upsertDriverShiftGoal,
  incrementOtpFailedAttempts,
  recordBookingCancellationMeta,
  releaseBookingByDriver,
} from '../models/bookingModel.js';
import {
  findUserById,
  addUserPendingPenalty,
  getUserPendingPenalty,
  consumeUserPendingPenalty,
} from '../models/userModel.js';
import { DRIVER_SHARE_RATE } from '../models/payoutModel.js';
import { getDriverKycByDriverId } from '../models/kycModel.js';
import { refundRazorpayPayment } from './paymentController.js';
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

// Anti-bypass contact protection: mask raw phone numbers until Pickup OTP is verified
const maskPhoneNumber = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return 'Protected contact';
  return `••••••${digits.slice(-2)}`;
};

const isDirectContactUnlocked = (bookingStatus, viewerRole) =>
  viewerRole === 'admin' ||
  bookingStatus === 'picked_up' ||
  bookingStatus === 'delivered';

const POST_ACCEPT_LATE_CANCEL_FEE = 50;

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

const MAX_INTERMEDIATE_STOPS = 3;
const DRIVER_COMMISSION_RATE = DRIVER_SHARE_RATE; // 0.85 (unified with payoutModel 15% platform fee)
const MAX_OTP_FAILED_ATTEMPTS = 5;

const isValidCoordinatePair = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

const normalizeStops = (rawStops) => {
  if (rawStops === undefined || rawStops === null || rawStops === '') {
    return { stops: [] };
  }
  if (!Array.isArray(rawStops)) {
    return { error: 'stops must be an array of intermediate locations.' };
  }
  if (rawStops.length > MAX_INTERMEDIATE_STOPS) {
    return {
      error: `You can add up to ${MAX_INTERMEDIATE_STOPS} intermediate stops per booking.`,
    };
  }

  const normalized = [];
  for (let i = 0; i < rawStops.length; i += 1) {
    const item = rawStops[i];
    const address = String(item?.address || '').trim().slice(0, 300);
    const lat = Number(item?.lat ?? item?.latitude);
    const lng = Number(item?.lng ?? item?.longitude);
    const note = item?.note ? String(item.note).trim().slice(0, 120) : '';

    if (!address) {
      return { error: `Stop #${i + 1} is missing an address.` };
    }
    if (!isValidCoordinatePair(lat, lng)) {
      return { error: `Stop #${i + 1} requires valid coordinates.` };
    }

    normalized.push({
      address,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      note,
    });
  }

  return { stops: normalized };
};

const parseScheduledAt = (rawScheduledAt) => {
  if (rawScheduledAt === undefined || rawScheduledAt === null || rawScheduledAt === '') {
    return { scheduledAt: null };
  }
  const dt = new Date(rawScheduledAt);
  if (Number.isNaN(dt.getTime())) {
    return { error: 'Invalid scheduled pickup date/time.' };
  }
  const nowMs = Date.now();
  const minMs = nowMs + 15 * 60 * 1000;
  const maxMs = nowMs + 7 * 24 * 60 * 60 * 1000 + 5 * 60 * 1000;
  if (dt.getTime() < minMs) {
    return { error: 'Scheduled pickup must be at least 20 minutes from now.' };
  }
  if (dt.getTime() > maxMs) {
    return { error: 'Scheduled pickup can be booked up to 7 days in advance.' };
  }
  return { scheduledAt: dt.toISOString() };
};

const parseBookingStops = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const MAX_HANDOVER_DISTANCE_KM = 2.0;
const UPI_UTR_REGEX = /^[A-Za-z0-9]{10,24}$/;

const computeRoadDistanceWithFallback = async (
  pickupLat,
  pickupLng,
  dropLat,
  dropLng,
  stops = []
) => {
  const fallbackKm =
    stops.length > 0
      ? calculateMultiStopDistanceKm([
          { lat: pickupLat, lng: pickupLng },
          ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
          { lat: dropLat, lng: dropLng },
        ])
      : calculateDistanceKm(pickupLat, pickupLng, dropLat, dropLng);

  const apiKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    return { distanceKm: fallbackKm, source: 'estimated_road', tollCharge: 0 };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const body = {
      origin: { location: { latLng: { latitude: pickupLat, longitude: pickupLng } } },
      destination: { location: { latLng: { latitude: dropLat, longitude: dropLng } } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      extraComputations: ['TOLLS'],
      languageCode: 'en-IN',
      units: 'METRIC',
    };
    if (stops.length > 0) {
      body.intermediates = stops.map((s) => ({
        location: { latLng: { latitude: s.lat, longitude: s.lng } },
      }));
    }

    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.travelAdvisory.tollInfo',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { distanceKm: fallbackKm, source: 'estimated_road', tollCharge: 0 };
    }
    const payload = await res.json().catch(() => ({}));
    const route = payload?.routes?.[0];
    const meters = Number(route?.distanceMeters);
    if (!Number.isFinite(meters) || meters <= 0) {
      return { distanceKm: fallbackKm, source: 'estimated_road', tollCharge: 0 };
    }

    const estimatedPrice = route?.travelAdvisory?.tollInfo?.estimatedPrice?.[0];
    const tollUnits = Number(estimatedPrice?.units) || 0;
    const tollNanos = Number(estimatedPrice?.nanos) || 0;
    const tollCharge =
      estimatedPrice?.currencyCode === 'INR'
        ? Math.max(0, Math.round(tollUnits + tollNanos / 1e9))
        : 0;

    return {
      distanceKm: Math.max(1, Number((meters / 1000).toFixed(1))),
      source: 'google_routes_v2',
      tollCharge,
    };
  } catch {
    return { distanceKm: fallbackKm, source: 'estimated_road', tollCharge: 0 };
  }
};

export const estimateFare = async (req, res) => {
  const {
    approxWeight,
    isFragile,
    pickupLat,
    pickupLng,
    dropLat,
    dropLng,
    stops: rawStops,
    loadingHelp = false,
  } = req.body || {};

  if (approxWeight === undefined || approxWeight === null) {
    return res.status(400).json({ message: 'approxWeight is required' });
  }

  const weight = Number(approxWeight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return res.status(400).json({ message: 'approxWeight must be a positive number' });
  }

  const { stops, error: stopsError } = normalizeStops(rawStops);
  if (stopsError) {
    return res.status(400).json({ message: stopsError });
  }

  let distanceKm = null;
  let distanceSource = 'estimated_road';
  let tollCharge = 0;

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

    const road = await computeRoadDistanceWithFallback(pLat, pLng, dLat, dLng, stops);
    distanceKm = road.distanceKm;
    distanceSource = road.source;
    tollCharge = road.tollCharge;
  }

  const vehicleOptions = getVehicleOptionsWithFare(
    weight,
    Boolean(isFragile),
    distanceKm,
    stops.length,
    { loadingHelp: Boolean(loadingHelp), tollCharge }
  );

  return res.status(200).json({
    message: vehicleOptions.length
      ? 'Vehicle options fetched successfully'
      : 'No suitable vehicle found',
    distanceKm: vehicleOptions[0]?.distanceKm ?? distanceKm,
    distanceSource,
    tollCharge,
    stopCount: stops.length,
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
    scheduledAt: rawScheduledAt,
    stops: rawStops,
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
  // MULTI-STOP & SCHEDULED PICKUP VALIDATION
  // --------------------------------------------------

  const { stops, error: stopsError } = normalizeStops(rawStops);
  if (stopsError) {
    return res.status(400).json({ message: stopsError });
  }

  const { scheduledAt, error: scheduleError } = parseScheduledAt(rawScheduledAt);
  if (scheduleError) {
    return res.status(400).json({ message: scheduleError });
  }

  // --------------------------------------------------
  // DISTANCE + VEHICLE VALIDATION (SERVER-SIDE FARE)
  // --------------------------------------------------

  const road = await computeRoadDistanceWithFallback(
    pickupLatitude,
    pickupLongitude,
    dropLatitude,
    dropLongitude,
    stops
  );
  const distanceKm = road.distanceKm;
  const distanceSource = road.source;
  const tollCharge = road.tollCharge;
  const loadingHelpRequested = Boolean(req.body?.loadingHelp);

  const validOptions = getVehicleOptionsWithFare(
    weight,
    fragile,
    distanceKm,
    stops.length,
    { loadingHelp: loadingHelpRequested, tollCharge }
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
  let penaltyAppliedInr = 0;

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
    // APPLY ANY PENDING LATE-CANCELLATION PENALTY
    // ------------------------------------------------

    const pendingPenalty = await getUserPendingPenalty(customerId);
    if (pendingPenalty > 0) {
      const consumed = await consumeUserPendingPenalty(customerId, pendingPenalty);
      if (consumed) {
        penaltyAppliedInr = pendingPenalty;
        finalFare += penaltyAppliedInr;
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
      penaltyAppliedInr,
      scheduledAt,
      stops,
      distanceSource,
      nightSurge: selectedVehicle.fareBreakdown?.nightSurge || 0,
      loadingHelpFee: selectedVehicle.fareBreakdown?.loadingHelpFee || 0,
      tollCharge,
    });

    // ------------------------------------------------
    // SOCKET
    // ------------------------------------------------

    const io = req.app.get('io');

    // ----------------------------------------------
    // FIND NEAREST VERIFIED DRIVERS (MATCHING VEHICLE TYPE)
    // ----------------------------------------------
    const nearbyDrivers = await getNearestVerifiedDrivers(
      pickupLatitude,
      pickupLongitude,
      5,
      selectedVehicle.type
    );

    console.log(
      `🚚 Found ${nearbyDrivers.length} nearby drivers for booking #${booking.id}`
    );

    // ----------------------------------------------
    // SEND ONLY TO NEARBY DRIVERS (WITHOUT OTPs)
    // ----------------------------------------------
    const driverSafeBooking = sanitizeBookingForDriver(booking);

    for (const driver of nearbyDrivers) {
      const hasDistance =
        driver.distance_km !== null &&
        driver.distance_km !== undefined &&
        Number.isFinite(Number(driver.distance_km));
      const numericDistance = hasDistance ? Number(driver.distance_km) : null;

      if (io) {
        io.to(`user-${driver.id}`).emit('new-booking', {
          ...driverSafeBooking,
          distance_km: numericDistance,
        });
      }

      const distanceLabel = hasDistance
        ? `${numericDistance.toFixed(1)} km away`
        : 'Nearby matching load';

      console.log(
        `📦 Booking #${booking.id} sent to driver ${driver.id} (${distanceLabel})`
      );

      void dispatchNotification({
        io,
        userId: driver.id,
        bookingId: booking.id,
        eventType: 'new_booking_nearby',
        title: `New Ride Request — ₹${booking.estimated_fare} (${String(booking.vehicle_type).replace(/_/g, ' ')})`,
        body: `${distanceLabel} • ${booking.pickup_address} → ${booking.drop_address}`,
        targetUrl: '/dashboard/driver',
      });
    }

    // ------------------------------------------------
    // RESPONSE
    // ------------------------------------------------

    return res.status(201).json({
      message:
        penaltyAppliedInr > 0
          ? `Booking created successfully (includes ₹${penaltyAppliedInr} pending late-cancellation fee).`
          : 'Booking created successfully',
      penaltyAppliedInr,
      booking,
    });

  } catch (error) {
    if (referralDiscountApplied > 0) {
      await refundUserReferralCredits(customerId, referralDiscountApplied).catch(() => {});
    }
    if (penaltyAppliedInr > 0) {
      await addUserPendingPenalty(customerId, penaltyAppliedInr).catch(() => {});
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
  const requesterId = req.user.id;
  const requesterRole = req.user.role;

  try {
    let booking = null;

    if (requesterRole === 'admin') {
      booking = await getBookingByIdAny(bookingId);
    } else if (requesterRole === 'driver') {
      booking = await getBookingForDriverAction(bookingId, requesterId);
      if (booking) {
        booking = sanitizeBookingForDriver(booking);
      }
    } else {
      booking = await getBookingById(bookingId, requesterId);
    }

    if (!booking) {
      return res.status(404).json({
        message: 'Booking not found',
      });
    }

    const [driver, customer] = await Promise.all([
      booking.driver_id ? findUserById(booking.driver_id).catch(() => null) : null,
      requesterRole === 'admin' && booking.customer_id
        ? findUserById(booking.customer_id).catch(() => null)
        : null,
    ]);

    const contactUnlocked = isDirectContactUnlocked(booking.status, requesterRole);

    res.status(200).json({
      booking: {
        ...booking,
        driver: driver
          ? {
              id: driver.id,
              name: driver.name,
              phone: contactUnlocked ? driver.phone : null,
              masked_phone: maskPhoneNumber(driver.phone),
              contact_unlocked: contactUnlocked,
              latitude: driver.latitude ?? null,
              longitude: driver.longitude ?? null,
            }
          : null,
        ...(customer
          ? {
              customer: {
                id: customer.id,
                name: customer.name,
                phone: customer.phone || null,
                email: customer.email || null,
              },
            }
          : {}),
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

    const contactUnlocked = isDirectContactUnlocked(
      bookingAccess.status,
      req.user.role
    );

    return res.status(200).json({
      booking: {
        id: bookingAccess.id,
        status: bookingAccess.status,
        vehicle_type: bookingAccess.vehicle_type,
      },
      driver: {
        id: driverUser.id,
        name: driverUser.name,
        phone: contactUnlocked ? (driverUser.phone || null) : null,
        maskedPhone: maskPhoneNumber(driverUser.phone),
        contactUnlocked,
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
    const kyc = await getDriverKycByDriverId(req.user.id).catch(() => null);
    const bookings = await getAvailableBookings(kyc?.vehicle_type || null);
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
    const kyc = await getDriverKycByDriverId(driverId).catch(() => null);

    const booking = await assignDriverToBooking(
      bookingId,
      driverId,
      kyc?.vehicle_type || null
    );

    if (!booking) {
      return res.status(409).json({
        message:
          'Ride is no longer available, does not match your registered vehicle type, or you already have an active ride.',
      });
    }

    const driver = await findUserById(driverId);

    const customer = booking.customer_id
      ? await findUserById(booking.customer_id).catch(() => null)
      : null;

    const io = req.app.get('io');

    if (io) {
      // Dusre drivers ke available list se booking remove
      io.to('drivers').emit('booking-taken', {
        bookingId: booking.id,
      });

      // Customer ko immediately batao (phone masked until Pickup OTP verified)
      io.to(`user-${booking.customer_id}`).emit(
        'booking-accepted',
        {
          ...booking,
          driver: driver
            ? {
                id: driver.id,
                name: driver.name,
                phone: null,
                masked_phone: maskPhoneNumber(driver.phone),
                contact_unlocked: false,
                latitude: driver.latitude ?? null,
                longitude: driver.longitude ?? null,
              }
            : null,
        }
      );

      // Admin live monitor ko bhi turant sync karo
      io.to('admins').emit('booking-accepted', {
        ...booking,
        driver: driver
          ? {
              id: driver.id,
              name: driver.name,
              phone: driver.phone,
              masked_phone: maskPhoneNumber(driver.phone),
              contact_unlocked: true,
              latitude: driver.latitude ?? null,
              longitude: driver.longitude ?? null,
            }
          : null,
      });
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
        customer_name: customer?.name || 'Customer',
        customer_phone: null,
        customer_masked_phone: maskPhoneNumber(customer?.phone),
        contact_unlocked: false,
        driver: driver
          ? {
              id: driver.id,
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
      if (Number(existingBooking.otp_failed_attempts) >= MAX_OTP_FAILED_ATTEMPTS) {
        return res.status(429).json({
          message:
            'Too many invalid OTP attempts. Handover verification is temporarily locked. Please contact MiniLoad support.',
        });
      }

      if (typeof otp !== 'string' || !/^\d{4}$/.test(otp.trim())) {
        return res.status(400).json({
          message:
            status === 'picked_up'
              ? 'Please enter the 4-digit Pickup OTP provided by the customer.'
              : 'Please enter the 4-digit Delivery OTP provided by the customer.',
        });
      }

      if (!verifyOtpConstantTime(expectedOtp, otp)) {
        const failedCount = await incrementOtpFailedAttempts(bookingId).catch(() => 1);
        const remaining = Math.max(0, MAX_OTP_FAILED_ATTEMPTS - failedCount);
        if (remaining === 0) {
          return res.status(429).json({
            message:
              'Maximum OTP attempts reached. Verification is locked. Please contact MiniLoad support.',
          });
        }
        return res.status(400).json({
          message:
            status === 'picked_up'
              ? `Invalid Pickup OTP (${remaining} attempt${remaining === 1 ? '' : 's'} remaining). Confirm the 4-digit code with the customer.`
              : `Invalid Delivery OTP (${remaining} attempt${remaining === 1 ? '' : 's'} remaining). Confirm the 4-digit code with the customer.`,
        });
      }
    }

    // Optional GPS proximity verification when driver coordinates are provided
    const reqDriverLat = req.body?.driverLat !== undefined ? Number(req.body.driverLat) : null;
    const reqDriverLng = req.body?.driverLng !== undefined ? Number(req.body.driverLng) : null;
    if (
      Number.isFinite(reqDriverLat) &&
      Number.isFinite(reqDriverLng) &&
      isValidCoordinatePair(reqDriverLat, reqDriverLng)
    ) {
      const targetLat =
        status === 'picked_up'
          ? Number(existingBooking.pickup_lat)
          : Number(existingBooking.drop_lat);
      const targetLng =
        status === 'picked_up'
          ? Number(existingBooking.pickup_lng)
          : Number(existingBooking.drop_lng);
      const distKm = calculateStraightDistanceKm(
        reqDriverLat,
        reqDriverLng,
        targetLat,
        targetLng
      );
      if (distKm !== null && distKm > MAX_HANDOVER_DISTANCE_KM) {
        return res.status(400).json({
          message: `You appear to be ${distKm.toFixed(1)} km away from the ${
            status === 'picked_up' ? 'pickup' : 'drop'
          } point. Please reach within ${MAX_HANDOVER_DISTANCE_KM} km before verifying OTP.`,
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

    const [driverUser, customerUser] = await Promise.all([
      findUserById(driverId).catch(() => null),
      booking.customer_id ? findUserById(booking.customer_id).catch(() => null) : null,
    ]);

    const unlockedDriverPayload = driverUser
      ? {
          id: driverUser.id,
          name: driverUser.name,
          phone: driverUser.phone || null,
          masked_phone: maskPhoneNumber(driverUser.phone),
          contact_unlocked: true,
          latitude: driverUser.latitude ?? null,
          longitude: driverUser.longitude ?? null,
        }
      : null;

    const io = req.app.get('io');
    if (io) {
      const statusPayload = {
        ...booking,
        ...(unlockedDriverPayload ? { driver: unlockedDriverPayload } : {}),
      };
      io.to(`user-${booking.customer_id}`).emit('booking-status-updated', statusPayload);
      io.to('admins').emit('booking-status-updated', statusPayload);
    }

    if (status === 'picked_up') {
      void dispatchNotification({
        io,
        userId: booking.customer_id,
        bookingId: booking.id,
        eventType: 'goods_picked_up',
        title: `Goods picked up — Booking #${booking.id}`,
        body: `Your cargo is loaded and on the way to ${booking.drop_address}. Direct driver calling is now unlocked.`,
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
      booking: {
        ...sanitizeBookingForDriver(booking),
        customer_name: customerUser?.name || 'Customer',
        customer_phone:
          booking.status === 'picked_up' || booking.status === 'delivered'
            ? customerUser?.phone || null
            : null,
        customer_masked_phone: maskPhoneNumber(customerUser?.phone),
        contact_unlocked:
          booking.status === 'picked_up' || booking.status === 'delivered',
      },
    });
  } catch (error) {
    console.error('Update Status Error:', error);
    res.status(500).json({ message: 'Server error updating status' });
  }
};

export const cancelBooking = async (req, res) => {
  const bookingId = req.params.id;

  try {
    const preCancelMeta = await getBookingAccessById(bookingId).catch(() => null);
    const wasAcceptedByDriver = Boolean(
      preCancelMeta &&
        preCancelMeta.status === 'accepted' &&
        preCancelMeta.driver_id &&
        req.user.role !== 'admin'
    );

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

    const lateCancelFee = wasAcceptedByDriver ? POST_ACCEPT_LATE_CANCEL_FEE : 0;
    const cancelReason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 300)
        : null;

    if (lateCancelFee > 0) {
      await addUserPendingPenalty(booking.customer_id, lateCancelFee).catch(() => {});
    }

    // Automatic Razorpay refund when cancelling an online-paid booking
    let refundResult = null;
    if (
      booking.payment_status === 'paid' &&
      booking.payment_method === 'online' &&
      booking.payment_transaction_id
    ) {
      const fareInr = Math.max(0, Math.round(Number(booking.estimated_fare) || 0));
      const refundAmountInr = Math.max(0, fareInr - lateCancelFee);
      if (refundAmountInr > 0) {
        refundResult = await refundRazorpayPayment({
          paymentId: booking.payment_transaction_id,
          amountPaise: refundAmountInr * 100,
          bookingId: booking.id,
          reason: cancelReason || 'Booking cancelled',
        });
        const updatedRefundBooking = await updateBookingRefundStatus(booking.id, {
          paymentStatus: refundResult.status,
          refundId: refundResult.refundId,
          refundAmountInr,
        }).catch(() => null);
        if (updatedRefundBooking) {
          booking.payment_status = updatedRefundBooking.payment_status;
          booking.refund_id = updatedRefundBooking.refund_id;
          booking.refund_amount_inr = updatedRefundBooking.refund_amount_inr;
        }
      }
    }

    const metaUpdated = await recordBookingCancellationMeta(booking.id, {
      lateCancelFee,
      cancelledByRole: req.user.role,
      cancelReason,
    }).catch(() => null);
    if (metaUpdated) {
      booking.late_cancel_fee = metaUpdated.late_cancel_fee;
      booking.cancelled_by_role = metaUpdated.cancelled_by_role;
      booking.cancel_reason = metaUpdated.cancel_reason;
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
      io.to('admins').emit('booking-status-updated', booking);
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

    if (wasAcceptedByDriver) {
      const adminIds = await getAdminUserIds().catch(() => []);
      for (const adminId of adminIds) {
        void dispatchNotification({
          io,
          userId: adminId,
          bookingId: booking.id,
          eventType: 'post_accept_cancellation',
          title: `Post-accept cancel alert — Booking #${booking.id}`,
          body: `Customer cancelled after driver #${booking.driver_id} accepted. Late-cancel fee (₹${lateCancelFee}) & anti-bypass audit flagged.`,
          targetUrl: `/tracking/${booking.id}`,
        });
      }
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
          : wasAcceptedByDriver
          ? `Booking #${booking.id} cancelled after driver assignment. ₹${lateCancelFee} late-cancellation fee applies on next trip.`
          : `Your booking #${booking.id} has been cancelled.`,
      targetUrl: '/dashboard/user',
    });

    return res.status(200).json({
      message: wasAcceptedByDriver
        ? `Booking cancelled. A ₹${lateCancelFee} post-acceptance cancellation fee applies to compensate your assigned driver.`
        : 'Booking cancelled successfully',
      lateCancelFee,
      bypassRiskFlag: wasAcceptedByDriver,
      booking,
    });
  } catch (error) {
    console.error('Cancel Booking Error:', error);
    return res.status(500).json({
      message: 'Server error cancelling booking',
    });
  }
};

export const driverCancelBooking = async (req, res) => {
  const bookingId = req.params.id;
  const driverId = req.user.id;
  const cancelReason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 300)
      : 'Released by assigned driver';

  try {
    const released = await releaseBookingByDriver(bookingId, driverId, cancelReason);
    if (!released) {
      return res.status(409).json({
        message: 'Only your accepted bookings before pickup can be released.',
      });
    }

    const driverSafeBooking = sanitizeBookingForDriver(released);
    const io = req.app.get('io');

    if (io) {
      io.to(`user-${released.customer_id}`).emit('booking-status-updated', {
        ...released,
        driver: null,
      });
      io.to('admins').emit('booking-status-updated', {
        ...released,
        driver: null,
      });
      io.to('drivers').emit('new-booking', driverSafeBooking);
    }

    // Re-alert nearest matching drivers on their mobile screens (exclude driver who released)
    const pLat = Number(released.pickup_lat);
    const pLng = Number(released.pickup_lng);
    if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
      const nextDrivers = await getNearestVerifiedDrivers(
        pLat,
        pLng,
        5,
        released.vehicle_type,
        driverId
      ).catch(() => []);
      for (const candidate of nextDrivers) {
        const hasDist =
          candidate.distance_km !== null &&
          candidate.distance_km !== undefined &&
          Number.isFinite(Number(candidate.distance_km));
        const distLabel = hasDist
          ? `${Number(candidate.distance_km).toFixed(1)} km away`
          : 'Reassigned nearby load';
        void dispatchNotification({
          io,
          userId: candidate.id,
          bookingId: released.id,
          eventType: 'new_booking_nearby',
          title: `Urgent Ride Available — ₹${released.estimated_fare}`,
          body: `${distLabel} • ${released.pickup_address} → ${released.drop_address}`,
          targetUrl: '/dashboard/driver',
        });
      }
    }

    void dispatchNotification({
      io,
      userId: released.customer_id,
      bookingId: released.id,
      eventType: 'booking_cancelled',
      title: `Reassigning driver — Booking #${released.id}`,
      body: 'Your previous driver released this trip. Your booking is back in the live queue for the next nearby partner.',
      targetUrl: `/tracking/${released.id}`,
    });

    const adminIds = await getAdminUserIds().catch(() => []);
    for (const adminId of adminIds) {
      void dispatchNotification({
        io,
        userId: adminId,
        bookingId: released.id,
        eventType: 'booking_cancelled',
        title: `Driver released Booking #${released.id}`,
        body: `Driver #${driverId} released accepted trip (${cancelReason}). Returned to pending queue.`,
        targetUrl: '/dashboard/admin',
      });
    }

    return res.status(200).json({
      message: 'Trip released back to the available booking queue.',
      booking: driverSafeBooking,
    });
  } catch (error) {
    console.error('Driver Cancel Booking Error:', error);
    return res.status(500).json({
      message: 'Server error releasing booking',
    });
  }
};

export const getMyDriverBookings = async (req, res) => {
  try {
    const bookings = await getBookingsByDriver(req.user.id);

    const enrichedBookings = await Promise.all(
      bookings.map(async (b) => {
        const safe = sanitizeBookingForDriver(b);
        if (b.status === 'accepted' || b.status === 'picked_up') {
          const customer = b.customer_id
            ? await findUserById(b.customer_id).catch(() => null)
            : null;
          const unlocked = b.status === 'picked_up';
          return {
            ...safe,
            customer_name: customer?.name || 'Customer',
            customer_phone: unlocked ? customer?.phone || null : null,
            customer_masked_phone: maskPhoneNumber(customer?.phone),
            contact_unlocked: unlocked,
          };
        }
        return {
          ...safe,
          customer_phone: null,
          contact_unlocked: false,
        };
      })
    );

    res.status(200).json({
      bookings: enrichedBookings,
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
      utrReference,
    } = req.body || {};

    // Drivers can only confirm Cash or UPI receipt — Online Razorpay payments
    // are strictly verified server-side via Razorpay signature/webhook.
    if (!['cash', 'upi'].includes(paymentMethod)) {
      return res.status(400).json({
        message:
          paymentMethod === 'online'
            ? 'Online Razorpay payments are verified automatically by the payment gateway and cannot be marked manually.'
            : 'Invalid payment method. Use cash or upi.',
      });
    }

    const existingBooking = await getBookingForDriverAction(bookingId, driverId);
    if (!existingBooking) {
      return res.status(404).json({
        message: 'Booking not found or not assigned to you.',
      });
    }

    let proofReference = null;
    if (paymentMethod === 'upi') {
      const candidateUtr =
        typeof utrReference === 'string' && utrReference.trim()
          ? utrReference.trim().toUpperCase()
          : String(existingBooking.payment_reference || '').trim().toUpperCase();
      if (!candidateUtr || !UPI_UTR_REGEX.test(candidateUtr)) {
        return res.status(400).json({
          message:
            'Please provide a valid 10–24 character UPI UTR / Transaction ID (or ask the customer to submit it first) to mark UPI payment received.',
        });
      }
      proofReference = candidateUtr;
    } else {
      proofReference = `CASH-D${driverId}-${Date.now().toString(36).toUpperCase()}`;
    }

    // ----------------------------------------------
    // MARK PAYMENT PAID
    // ----------------------------------------------

    const booking =
      await markBookingPaymentPaid(
        bookingId,
        driverId,
        paymentMethod,
        proofReference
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
      const paymentPayload = {
        bookingId: booking.id,
        paymentStatus: booking.payment_status,
        paymentMethod: booking.payment_method,
        paidAt: booking.paid_at,
      };
      io.to(`user-${booking.customer_id}`).emit('payment-completed', paymentPayload);
      io.to('admins').emit('payment-completed', paymentPayload);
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

// --------------------------------------------------
// LIVE TRIP SHARE LINK (CREATE / REVOKE / PUBLIC READ)
// --------------------------------------------------

export const createBookingShareLink = async (req, res) => {
  const bookingId = Number(req.params.id);
  const customerId = req.user.id;
  const regenerate = Boolean(req.body?.regenerate);

  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ message: 'Invalid booking ID.' });
  }

  try {
    const existing = await getBookingById(bookingId, customerId);
    if (!existing) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const token =
      existing.share_token && !regenerate
        ? existing.share_token
        : crypto.randomBytes(24).toString('hex');

    const updated =
      existing.share_token && !regenerate
        ? existing
        : await setBookingShareToken(bookingId, customerId, token);

    if (!updated) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    return res.status(200).json({
      message: 'Live tracking share link is active.',
      shareToken: updated.share_token,
      sharePath: `/track/shared/${updated.share_token}`,
    });
  } catch (error) {
    console.error('Create Share Link Error:', error);
    return res.status(500).json({ message: 'Failed to create share link.' });
  }
};

export const revokeBookingShareLink = async (req, res) => {
  const bookingId = Number(req.params.id);
  const customerId = req.user.id;

  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ message: 'Invalid booking ID.' });
  }

  try {
    const updated = await clearBookingShareToken(bookingId, customerId);
    if (!updated) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    return res.status(200).json({
      message: 'Live tracking share link revoked.',
    });
  } catch (error) {
    console.error('Revoke Share Link Error:', error);
    return res.status(500).json({ message: 'Failed to revoke share link.' });
  }
};

export const getSharedBookingPublic = async (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!/^[a-f0-9]{32,64}$/i.test(token)) {
    return res.status(404).json({ message: 'Shared tracking link not found or expired.' });
  }

  try {
    const booking = await getBookingByShareToken(token);
    if (!booking) {
      return res.status(404).json({ message: 'Shared tracking link not found or revoked.' });
    }

    let driverPublic = null;
    if (booking.driver_id) {
      const [driverUser, kycInfo] = await Promise.all([
        findUserById(booking.driver_id).catch(() => null),
        getDriverKycByDriverId(booking.driver_id).catch(() => null),
      ]);

      if (driverUser) {
        const firstName = String(driverUser.name || 'Driver').trim().split(/\s+/)[0];
        const vType = kycInfo?.vehicle_type || booking.vehicle_type || 'tata_ace';
        const vMeta = VEHICLE_METADATA[vType] || {
          label: String(vType).replace(/_/g, ' '),
        };
        driverPublic = {
          firstName,
          isVerified: Boolean(driverUser.is_verified),
          latitude: driverUser.latitude !== null && driverUser.latitude !== undefined ? Number(driverUser.latitude) : null,
          longitude: driverUser.longitude !== null && driverUser.longitude !== undefined ? Number(driverUser.longitude) : null,
          locationUpdatedAt: driverUser.location_updated_at || null,
          vehicleNumber: kycInfo?.vehicle_number || null,
          vehicleLabel: vMeta.label,
        };
      }
    }

    const vMeta = VEHICLE_METADATA[booking.vehicle_type] || {
      label: String(booking.vehicle_type || 'Mini Truck').replace(/_/g, ' '),
    };

    // Strict PII-free payload: zero customer email, phone, OTPs, or fare internals
    return res.status(200).json({
      trip: {
        id: booking.id,
        status: booking.status,
        pickupAddress: booking.pickup_address,
        dropAddress: booking.drop_address,
        pickupLat: Number(booking.pickup_lat),
        pickupLng: Number(booking.pickup_lng),
        dropLat: Number(booking.drop_lat),
        dropLng: Number(booking.drop_lng),
        stops: parseBookingStops(booking.stops),
        scheduledAt: booking.scheduled_at || null,
        vehicleType: booking.vehicle_type,
        vehicleLabel: vMeta.label,
        goodsCategory: booking.goods_category,
        sosActive: Boolean(booking.sos_active),
        createdAt: booking.created_at,
        driver: driverPublic,
      },
    });
  } catch (error) {
    console.error('Get Shared Booking Error:', error);
    return res.status(500).json({ message: 'Failed to load shared trip status.' });
  }
};

// --------------------------------------------------
// SOS EMERGENCY SAFETY ALERT
// --------------------------------------------------

export const triggerBookingSos = async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ message: 'Invalid booking ID.' });
  }

  try {
    const access = await getBookingAccessById(bookingId);
    if (!access) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const isCustomerOwner = Number(access.customer_id) === Number(req.user.id);
    const isAssignedDriver =
      access.driver_id !== null && Number(access.driver_id) === Number(req.user.id);
    const isAdmin = req.user.role === 'admin';

    if (!isCustomerOwner && !isAssignedDriver && !isAdmin) {
      return res.status(403).json({
        message: 'You are not authorized to trigger SOS on this booking.',
      });
    }

    const rawLat = req.body?.latitude;
    const rawLng = req.body?.longitude;
    const lat =
      rawLat !== undefined && rawLat !== null && rawLat !== ''
        ? Number(rawLat)
        : null;
    const lng =
      rawLng !== undefined && rawLng !== null && rawLng !== ''
        ? Number(rawLng)
        : null;

    const validLat = lat !== null && Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : null;
    const validLng = lng !== null && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : null;
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 300) : 'Emergency assistance requested during active trip';

    const alert = await createSosAlert({
      bookingId,
      triggeredByUserId: req.user.id,
      triggeredByRole: req.user.role,
      latitude: validLat,
      longitude: validLng,
      note,
    });

    const io = req.app.get('io');
    const adminIds = await getAdminUserIds().catch(() => []);
    const coordsText =
      validLat !== null && validLng !== null
        ? ` at (${validLat.toFixed(4)}, ${validLng.toFixed(4)})`
        : '';

    for (const adminId of adminIds) {
      if (io) {
        io.to(`user-${adminId}`).emit('sos-alert', {
          bookingId,
          alert,
          triggeredByRole: req.user.role,
        });
      }
      void dispatchNotification({
        io,
        userId: adminId,
        bookingId,
        eventType: 'sos_emergency',
        title: `URGENT SOS — Booking #${bookingId}`,
        body: `${req.user.role === 'driver' ? 'Driver' : 'Customer'} triggered SOS${coordsText}. ${note}`,
        targetUrl: '/dashboard/admin',
      });
    }

    // Notify counterpart on the trip as well
    const counterpartUserId = isCustomerOwner
      ? access.driver_id
      : isAssignedDriver
        ? access.customer_id
        : null;

    if (counterpartUserId) {
      void dispatchNotification({
        io,
        userId: counterpartUserId,
        bookingId,
        eventType: 'sos_emergency',
        title: `Safety SOS triggered on Booking #${bookingId}`,
        body: 'MiniLoad safety team has been alerted. Please stay safe and contact support if needed.',
        targetUrl: isCustomerOwner ? '/dashboard/driver' : `/tracking/${bookingId}`,
      });
    }

    return res.status(201).json({
      message: 'SOS alert dispatched to MiniLoad safety team.',
      alert,
    });
  } catch (error) {
    console.error('Trigger SOS Error:', error);
    return res.status(500).json({ message: 'Failed to trigger SOS alert.' });
  }
};

// --------------------------------------------------
// DRIVER EARNINGS ANALYTICS & DAILY SHIFT GOALS
// --------------------------------------------------

export const getDriverAnalytics = async (req, res) => {
  const driverId = req.user.id;
  const requestedDays = Number(req.query.days);
  const days = requestedDays === 30 ? 30 : 7;

  try {
    const [allDriverBookings, storedGoal] = await Promise.all([
      getBookingsByDriver(driverId),
      getDriverShiftGoal(driverId).catch(() => null),
    ]);

    const goal = {
      dailyTargetInr: Number(storedGoal?.daily_target_inr) || 1500,
      dailyTripsTarget: Number(storedGoal?.daily_trips_target) || 5,
    };

    const deliveredBookings = allDriverBookings.filter(
      (b) => b.status === 'delivered'
    );

    // Build continuous date buckets (YYYY-MM-DD in local server date / UTC day)
    const today = new Date();
    const toDateKey = (dateObj) => {
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    const todayKey = toDateKey(today);
    const buckets = new Map();
    const orderedKeys = [];

    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toDateKey(d);
      orderedKeys.push(key);
      buckets.set(key, {
        date: key,
        label: d.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        shortDay: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        earnings: 0,
        grossFare: 0,
        trips: 0,
      });
    }

    let todayEarnings = 0;
    let todayTrips = 0;

    for (const b of deliveredBookings) {
      const refTime = b.paid_at || b.created_at;
      const dt = refTime ? new Date(refTime) : null;
      if (!dt || Number.isNaN(dt.getTime())) continue;

      const key = toDateKey(dt);
      const gross = Number(b.estimated_fare) || 0;
      const driverShare = Math.round(gross * DRIVER_COMMISSION_RATE);

      if (key === todayKey) {
        todayEarnings += driverShare;
        todayTrips += 1;
      }

      if (buckets.has(key)) {
        const entry = buckets.get(key);
        entry.earnings += driverShare;
        entry.grossFare += gross;
        entry.trips += 1;
      }
    }

    const series = orderedKeys.map((k) => buckets.get(k));
    const periodEarnings = series.reduce((sum, item) => sum + item.earnings, 0);
    const periodGrossFare = series.reduce((sum, item) => sum + item.grossFare, 0);
    const periodTrips = series.reduce((sum, item) => sum + item.trips, 0);
    const avgPerTrip = periodTrips > 0 ? Math.round(periodEarnings / periodTrips) : 0;
    const bestDay = series.reduce(
      (best, item) => (item.earnings > best.earnings ? item : best),
      { label: '—', earnings: 0, trips: 0 }
    );

    const goalProgressPct = Math.min(
      100,
      Math.round((todayEarnings / Math.max(1, goal.dailyTargetInr)) * 100)
    );

    return res.status(200).json({
      days,
      commissionRate: DRIVER_COMMISSION_RATE,
      summary: {
        periodEarnings,
        periodGrossFare,
        periodTrips,
        avgPerTrip,
        bestDay,
      },
      today: {
        date: todayKey,
        earnings: todayEarnings,
        trips: todayTrips,
        remainingInr: Math.max(0, goal.dailyTargetInr - todayEarnings),
        progressPct: goalProgressPct,
      },
      goal,
      series,
    });
  } catch (error) {
    console.error('Get Driver Analytics Error:', error);
    return res.status(500).json({ message: 'Failed to load driver earnings analytics.' });
  }
};

export const updateDriverShiftGoal = async (req, res) => {
  const driverId = req.user.id;
  const dailyTargetInr = Math.round(Number(req.body?.dailyTargetInr));
  const dailyTripsTarget = Math.round(Number(req.body?.dailyTripsTarget));

  if (
    !Number.isFinite(dailyTargetInr) ||
    dailyTargetInr < 200 ||
    dailyTargetInr > 50000
  ) {
    return res.status(400).json({
      message: 'Daily earnings target must be between ₹200 and ₹50,000.',
    });
  }

  if (
    !Number.isFinite(dailyTripsTarget) ||
    dailyTripsTarget < 1 ||
    dailyTripsTarget > 50
  ) {
    return res.status(400).json({
      message: 'Daily trips target must be between 1 and 50 trips.',
    });
  }

  try {
    const saved = await upsertDriverShiftGoal(
      driverId,
      dailyTargetInr,
      dailyTripsTarget
    );

    return res.status(200).json({
      message: 'Daily shift goal updated.',
      goal: {
        dailyTargetInr: Number(saved.daily_target_inr),
        dailyTripsTarget: Number(saved.daily_trips_target),
      },
    });
  } catch (error) {
    console.error('Update Driver Shift Goal Error:', error);
    return res.status(500).json({ message: 'Failed to update shift goal.' });
  }
};