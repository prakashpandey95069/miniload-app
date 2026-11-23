import pool from '../config/db.js';

// --------------------------------------------------
// CREATE BOOKING
// --------------------------------------------------

export const createBooking = async (bookingData) => {
  const {
    customerId,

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
    estimatedFare,
  } = bookingData;

  const result = await pool.query(
    `INSERT INTO bookings
      (
        customer_id,
        pickup_address,
        drop_address,

        pickup_lat,
        pickup_lng,

        drop_lat,
        drop_lng,

        goods_category,
        approx_weight,
        is_fragile,
        vehicle_type,
        estimated_fare
      )

     VALUES
      (
        $1, $2, $3,
        $4, $5,
        $6, $7,
        $8, $9, $10, $11, $12
      )

     RETURNING *`,
    [
      customerId,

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
      estimatedFare,
    ]
  );

  return result.rows[0];
};

// --------------------------------------------------
// CUSTOMER BOOKINGS
// --------------------------------------------------

export const getBookingsByCustomer = async (customerId) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE customer_id = $1
     ORDER BY created_at DESC`,
    [customerId]
  );

  return result.rows;
};

// --------------------------------------------------
// AVAILABLE BOOKINGS FOR DRIVERS
// --------------------------------------------------

export const getAvailableBookings = async () => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE status = 'pending'
       AND driver_id IS NULL
     ORDER BY created_at ASC`
  );

  return result.rows;
};

// --------------------------------------------------
// ASSIGN DRIVER TO BOOKING
// Atomic check:
// 2 drivers same booking accept nahi kar sakte
// --------------------------------------------------

export const assignDriverToBooking = async (
  bookingId,
  driverId
) => {
  const result = await pool.query(
    `
    UPDATE bookings
    SET
      driver_id = $1,
      status = 'accepted'
    WHERE
      id = $2
      AND status = 'pending'
      AND driver_id IS NULL

      -- Driver ke paas already active ride nahi honi chahiye
      AND NOT EXISTS (
        SELECT 1
        FROM bookings
        WHERE driver_id = $1
          AND status IN ('accepted', 'picked_up')
      )

    RETURNING *
    `,
    [driverId, bookingId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// UPDATE BOOKING STATUS
// --------------------------------------------------

export const updateBookingStatus = async (
  bookingId,
  driverId,
  newStatus
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = $1
     WHERE id = $2
       AND driver_id = $3
     RETURNING *`,
    [newStatus, bookingId, driverId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// DRIVER BOOKINGS
// --------------------------------------------------

export const getBookingsByDriver = async (
  driverId
) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE driver_id = $1
     ORDER BY created_at DESC`,
    [driverId]
  );

  return result.rows;
};

// --------------------------------------------------
// GET SINGLE CUSTOMER BOOKING
// --------------------------------------------------

export const getBookingById = async (
  bookingId,
  customerId
) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE id = $1
       AND customer_id = $2`,
    [bookingId, customerId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// FIND NEAREST VERIFIED DRIVERS
// --------------------------------------------------

export const getNearestVerifiedDrivers = async (
  pickupLat,
  pickupLng,
  limit = 5
) => {
  const result = await pool.query(
    `
    SELECT
      id,
      name,
      phone,
      latitude,
      longitude,

      (
        6371 * acos(
          LEAST(
            1,
            GREATEST(
              -1,
              cos(radians($1))
              * cos(radians(latitude))
              * cos(radians(longitude) - radians($2))
              + sin(radians($1))
              * sin(radians(latitude))
            )
          )
        )
      ) AS distance_km

    FROM users

    WHERE role = 'driver'
      AND is_verified = true
      AND verification_status = 'approved'
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL

    ORDER BY distance_km ASC

    LIMIT $3
    `,
    [pickupLat, pickupLng, limit]
  );

  return result.rows;
};


// --------------------------------------------------
// MARK PAYMENT AS PAID
// --------------------------------------------------

export const markBookingPaymentPaid = async (
  bookingId,
  driverId,
  paymentMethod
) => {

  const result = await pool.query(
    `
    UPDATE bookings
    SET
      payment_status = 'paid',
      payment_method = $1,
      paid_at = NOW()
    WHERE
      id = $2
      AND driver_id = $3
      AND status = 'delivered'
      AND payment_status = 'pending'
    RETURNING *
    `,
    [
      paymentMethod,
      bookingId,
      driverId,
    ]
  );

  return result.rows[0];
};

