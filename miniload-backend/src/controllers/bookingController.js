import { getVehicleOptionsWithFare } from '../utils/vehicleMatching.js';
import {
  createBooking,
  getBookingsByCustomer,
  getAvailableBookings,
  assignDriverToBooking,
  updateBookingStatus,
  getBookingsByDriver,
  getBookingById,
  getNearestVerifiedDrivers,
  markBookingPaymentPaid,
} from '../models/bookingModel.js';
import { findUserById } from '../models/userModel.js';

const VALID_STATUSES = ['accepted', 'picked_up', 'delivered'];

export const estimateFare = (req, res) => {
  const { approxWeight, isFragile } = req.body || {};

  if (approxWeight === undefined || approxWeight === null) {
    return res.status(400).json({ message: 'approxWeight is required' });
  }

  const weight = Number(approxWeight);
  if (isNaN(weight) || weight <= 0) {
    return res.status(400).json({ message: 'approxWeight must be a positive number' });
  }

  const vehicleOptions = getVehicleOptionsWithFare(weight, Boolean(isFragile));

  res.status(200).json({
    message: vehicleOptions.length ? 'Vehicle options fetched successfully' : 'No suitable vehicle found',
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
  // VEHICLE VALIDATION
  // --------------------------------------------------

  const validOptions =
    getVehicleOptionsWithFare(
      weight,
      fragile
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

  try {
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

      estimatedFare:
        selectedVehicle.estimatedFare,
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
      // SEND ONLY TO NEARBY DRIVERS
      // ----------------------------------------------

      for (const driver of nearbyDrivers) {
        io.to(`user-${driver.id}`).emit(
          'new-booking',
          {
            ...booking,

            distance_km:
              Number(driver.distance_km),
          }
        );

        console.log(
          `📦 Booking #${booking.id} sent to driver ${driver.id} (${Number(
            driver.distance_km
          ).toFixed(2)} km)`
        );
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
export const getAvailableBookingsForDrivers = async (req, res) => {
  try {
    const bookings = await getAvailableBookings();
    res.status(200).json({ bookings });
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

    // Dusre drivers ke available list se booking remove
    io.to('drivers').emit('booking-taken', {
      bookingId: booking.id,
    });

    // Customer ko immediately batao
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

    return res.json({
      message: 'Booking accepted successfully',
      booking: {
        ...booking,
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
  const { status } = req.body || {};

  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ message: `status must be one of: ${VALID_STATUSES.join(', ')}` });
  }

  try {
    const booking = await updateBookingStatus(bookingId, driverId, status);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found or not assigned to you' });
    }

    const io = req.app.get('io');
    io.to(`user-${booking.customer_id}`).emit('booking-status-updated', booking);

    res.status(200).json({ message: 'Status updated', booking });
  } catch (error) {
    console.error('Update Status Error:', error);
    res.status(500).json({ message: 'Server error updating status' });
  }
};

export const getMyDriverBookings = async (req, res) => {
  try {
    const bookings = await getBookingsByDriver(req.user.id);
    res.status(200).json({ bookings });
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