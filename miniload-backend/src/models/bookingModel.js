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
    pickupOtp,
    deliveryOtp,
    referralDiscount = 0,
    penaltyAppliedInr = 0,
    scheduledAt = null,
    stops = [],
    distanceSource = 'estimated_road',
    nightSurge = 0,
    loadingHelpFee = 0,
    tollCharge = 0,
  } = bookingData;

  const serializedStops = JSON.stringify(Array.isArray(stops) ? stops : []);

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
        estimated_fare,
        pickup_otp,
        delivery_otp,
        referral_discount,
        penalty_applied_inr,
        scheduled_at,
        stops,
        distance_source,
        night_surge,
        loading_help_fee,
        toll_charge
      )

     VALUES
      (
        $1, $2, $3,
        $4, $5,
        $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16,
        $17, $18::jsonb,
        $19, $20, $21, $22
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
      pickupOtp || null,
      deliveryOtp || null,
      Math.max(0, Math.floor(Number(referralDiscount) || 0)),
      Math.max(0, Math.floor(Number(penaltyAppliedInr) || 0)),
      scheduledAt || null,
      serializedStops,
      String(distanceSource || 'estimated_road').slice(0, 32),
      Math.max(0, Math.floor(Number(nightSurge) || 0)),
      Math.max(0, Math.floor(Number(loadingHelpFee) || 0)),
      Math.max(0, Math.floor(Number(tollCharge) || 0)),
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

export const getAvailableBookings = async (vehicleTypeFilter = null) => {
  if (vehicleTypeFilter) {
    const result = await pool.query(
      `SELECT *
       FROM bookings
       WHERE status = 'pending'
         AND driver_id IS NULL
         AND vehicle_type = $1
       ORDER BY created_at ASC`,
      [vehicleTypeFilter]
    );
    return result.rows;
  }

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
// 2 drivers same booking accept nahi kar sakte + vehicle type match
// --------------------------------------------------

export const assignDriverToBooking = async (
  bookingId,
  driverId,
  requiredVehicleType = null
) => {
  const params = [driverId, bookingId];
  let vehicleCondition = '';
  if (requiredVehicleType) {
    params.push(requiredVehicleType);
    vehicleCondition = `AND vehicle_type = $${params.length}`;
  }

  const result = await pool.query(
    `
    UPDATE bookings
    SET
      driver_id = $1,
      status = 'accepted',
      otp_failed_attempts = 0
    WHERE
      id = $2
      AND status = 'pending'
      AND driver_id IS NULL
      ${vehicleCondition}

      -- Driver ke paas already active ride nahi honi chahiye
      AND NOT EXISTS (
        SELECT 1
        FROM bookings
        WHERE driver_id = $1
          AND status IN ('accepted', 'picked_up')
      )

    RETURNING *
    `,
    params
  );

  return result.rows[0];
};

// --------------------------------------------------
// UPDATE BOOKING STATUS (STRICT STATE TRANSITIONS)
// --------------------------------------------------

export const getBookingForDriverAction = async (
  bookingId,
  driverId
) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE id = $1
       AND driver_id = $2`,
    [bookingId, driverId]
  );

  return result.rows[0];
};

export const updateBookingStatus = async (
  bookingId,
  driverId,
  newStatus
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = $1,
         otp_failed_attempts = 0
     WHERE id = $2
       AND driver_id = $3
       AND (
         (status = 'accepted' AND $1 = 'picked_up')
         OR (status = 'picked_up' AND $1 = 'delivered')
       )
     RETURNING *`,
    [newStatus, bookingId, driverId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// CANCEL BOOKING (PENDING OR ACCEPTED ONLY)
// --------------------------------------------------

export const cancelBookingByCustomer = async (
  bookingId,
  customerId
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'cancelled'
     WHERE id = $1
       AND customer_id = $2
       AND status IN ('pending', 'accepted')
     RETURNING *`,
    [bookingId, customerId]
  );

  return result.rows[0];
};

export const cancelBookingByAdmin = async (
  bookingId
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'cancelled'
     WHERE id = $1
       AND status IN ('pending', 'accepted')
     RETURNING *`,
    [bookingId]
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

export const getBookingByIdAny = async (bookingId) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE id = $1`,
    [bookingId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// GET BOOKING OWNERSHIP METADATA
// --------------------------------------------------

export const getBookingAccessById = async (bookingId) => {
  const result = await pool.query(
    `SELECT id, customer_id, driver_id, status, vehicle_type
     FROM bookings
     WHERE id = $1`,
    [bookingId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// FIND NEAREST VERIFIED DRIVERS
// --------------------------------------------------

export const getNearestVerifiedDrivers = async (
  pickupLat,
  pickupLng,
  limit = 5,
  vehicleType = null,
  excludeDriverId = null
) => {
  const params = [pickupLat, pickupLng, limit];
  let vehicleFilter = '';
  if (vehicleType) {
    params.push(String(vehicleType));
    vehicleFilter = `AND (k.vehicle_type IS NULL OR k.vehicle_type = $${params.length})`;
  }
  let excludeFilter = '';
  if (excludeDriverId !== null && excludeDriverId !== undefined) {
    params.push(Number(excludeDriverId));
    excludeFilter = `AND u.id <> $${params.length}`;
  }

  const result = await pool.query(
    `
    SELECT
      u.id,
      u.name,
      u.phone,
      u.latitude,
      u.longitude,
      k.vehicle_type,

      CASE
        WHEN u.latitude IS NOT NULL AND u.longitude IS NOT NULL THEN (
          6371 * acos(
            LEAST(
              1,
              GREATEST(
                -1,
                cos(radians($1))
                * cos(radians(u.latitude))
                * cos(radians(u.longitude) - radians($2))
                + sin(radians($1))
                * sin(radians(u.latitude))
              )
            )
          )
        )
        ELSE NULL
      END AS distance_km

    FROM users u
    LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id

    WHERE u.role = 'driver'
      AND u.is_verified = true
      AND u.verification_status = 'approved'
      ${vehicleFilter}
      ${excludeFilter}
      AND (
        (u.latitude IS NOT NULL AND u.longitude IS NOT NULL)
        OR EXISTS (
          SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = u.id
        )
      )

    ORDER BY
      CASE WHEN u.latitude IS NOT NULL AND u.longitude IS NOT NULL THEN 0 ELSE 1 END ASC,
      distance_km ASC NULLS LAST

    LIMIT $3
    `,
    params
  );

  return result.rows;
};


// --------------------------------------------------
// MARK PAYMENT AS PAID
// --------------------------------------------------

export const markBookingPaymentPaid = async (
  bookingId,
  driverId,
  paymentMethod,
  paymentReference = null
) => {
  const result = await pool.query(
    `
    UPDATE bookings
    SET
      payment_status = 'paid',
      payment_method = $1,
      payment_reference = COALESCE($4, payment_reference),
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
      paymentReference || null,
    ]
  );

  return result.rows[0];
};

export const updateBookingRefundStatus = async (
  bookingId,
  { paymentStatus = 'refund_pending', refundId = null, refundAmountInr = 0 } = {}
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET payment_status = $1,
         refund_id = COALESCE($2, refund_id),
         refund_amount_inr = GREATEST(0, $3::int)
     WHERE id = $4
     RETURNING *`,
    [
      paymentStatus,
      refundId || null,
      Math.round(Number(refundAmountInr) || 0),
      Number(bookingId),
    ]
  );
  return result.rows[0] || null;
};

// --------------------------------------------------
// ONLINE PAYMENT ORDER & VERIFICATION
// --------------------------------------------------

export const saveBookingPaymentOrder = async (
  bookingId,
  customerId,
  paymentOrderId
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET payment_order_id = $1
     WHERE id = $2
       AND customer_id = $3
       AND status != 'cancelled'
       AND payment_status != 'paid'
     RETURNING *`,
    [paymentOrderId, bookingId, customerId]
  );

  return result.rows[0];
};

export const markBookingOnlinePaymentPaid = async (
  bookingId,
  customerId,
  transactionId
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET
       payment_status = 'paid',
       payment_method = 'online',
       payment_transaction_id = $1,
       paid_at = NOW()
     WHERE id = $2
       AND customer_id = $3
       AND status != 'cancelled'
       AND payment_status != 'paid'
     RETURNING *`,
    [transactionId, bookingId, customerId]
  );

  return result.rows[0];
};

export const saveBookingUpiReference = async (
  bookingId,
  customerId,
  paymentReference
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET payment_reference = $1
     WHERE id = $2
       AND customer_id = $3
       AND status != 'cancelled'
       AND payment_status != 'paid'
     RETURNING *`,
    [paymentReference, bookingId, customerId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// MARK DRIVER ARRIVING NEAR PICKUP (ONE-SHOT ATOMIC)
// --------------------------------------------------

export const markPickupArrivedNotified = async (bookingId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET pickup_arrived_notified_at = NOW()
     WHERE id = $1
       AND status = 'accepted'
       AND pickup_arrived_notified_at IS NULL
     RETURNING *`,
    [bookingId]
  );

  return result.rows[0];
};

// --------------------------------------------------
// DRIVER COMPLETED TRIPS COUNT (FOR TRUST PROFILE)
// --------------------------------------------------

export const getDriverCompletedTripsCount = async (driverId) => {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS completed_trips
     FROM bookings
     WHERE driver_id = $1
       AND status = 'delivered'`,
    [driverId]
  );

  return Number(result.rows[0]?.completed_trips) || 0;
};

// --------------------------------------------------
// LIVE TRIP SHARE LINK TOKENS
// --------------------------------------------------

export const setBookingShareToken = async (bookingId, customerId, shareToken) => {
  const result = await pool.query(
    `UPDATE bookings
     SET share_token = $1
     WHERE id = $2 AND customer_id = $3
     RETURNING *`,
    [shareToken, bookingId, customerId]
  );
  return result.rows[0];
};

export const clearBookingShareToken = async (bookingId, customerId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET share_token = NULL
     WHERE id = $1 AND customer_id = $2
     RETURNING *`,
    [bookingId, customerId]
  );
  return result.rows[0];
};

export const getBookingByShareToken = async (shareToken) => {
  const result = await pool.query(
    `SELECT *
     FROM bookings
     WHERE share_token = $1`,
    [shareToken]
  );
  return result.rows[0];
};

// --------------------------------------------------
// SOS EMERGENCY ALERTS
// --------------------------------------------------

export const createSosAlert = async ({
  bookingId,
  triggeredByUserId,
  triggeredByRole,
  latitude = null,
  longitude = null,
  note = null,
}) => {
  const alertResult = await pool.query(
    `INSERT INTO sos_alerts
      (booking_id, triggered_by_user_id, triggered_by_role, latitude, longitude, note)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [bookingId, triggeredByUserId, triggeredByRole, latitude, longitude, note]
  );

  await pool.query(
    `UPDATE bookings
     SET sos_active = TRUE, sos_triggered_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [bookingId]
  );

  return alertResult.rows[0];
};

export const getAdminUserIds = async () => {
  const result = await pool.query(
    `SELECT id FROM users WHERE role = 'admin'`
  );
  return result.rows.map((r) => Number(r.id)).filter(Number.isFinite);
};

// --------------------------------------------------
// DRIVER SHIFT GOALS
// --------------------------------------------------

export const getDriverShiftGoal = async (driverId) => {
  const result = await pool.query(
    `SELECT *
     FROM driver_shift_goals
     WHERE driver_id = $1`,
    [driverId]
  );
  return result.rows[0] || null;
};

export const upsertDriverShiftGoal = async (
  driverId,
  dailyTargetInr,
  dailyTripsTarget
) => {
  const result = await pool.query(
    `INSERT INTO driver_shift_goals (driver_id, daily_target_inr, daily_trips_target, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (driver_id)
     DO UPDATE SET
       daily_target_inr = EXCLUDED.daily_target_inr,
       daily_trips_target = EXCLUDED.daily_trips_target,
       updated_at = NOW()
     RETURNING *`,
    [driverId, dailyTargetInr, dailyTripsTarget]
  );
  return result.rows[0];
};

// --------------------------------------------------
// OTP ATTEMPT TRACKING & BRUTE-FORCE LOCKOUT
// --------------------------------------------------

export const incrementOtpFailedAttempts = async (bookingId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET otp_failed_attempts = COALESCE(otp_failed_attempts, 0) + 1
     WHERE id = $1
     RETURNING otp_failed_attempts`,
    [bookingId]
  );
  return Number(result.rows[0]?.otp_failed_attempts) || 0;
};

// --------------------------------------------------
// CANCELLATION METADATA & DRIVER TRIP RELEASE
// --------------------------------------------------

export const recordBookingCancellationMeta = async (
  bookingId,
  { lateCancelFee = 0, cancelledByRole = 'customer', cancelReason = null } = {}
) => {
  const result = await pool.query(
    `UPDATE bookings
     SET late_cancel_fee = $1,
         cancelled_by_role = $2,
         cancel_reason = $3
     WHERE id = $4
     RETURNING *`,
    [
      Math.max(0, Math.round(Number(lateCancelFee) || 0)),
      String(cancelledByRole || 'customer').slice(0, 24),
      cancelReason ? String(cancelReason).trim().slice(0, 300) : null,
      bookingId,
    ]
  );
  return result.rows[0];
};

export const releaseBookingByDriver = async (bookingId, driverId, reason = null) => {
  const result = await pool.query(
    `UPDATE bookings
     SET driver_id = NULL,
         status = 'pending',
         pickup_arrived_notified_at = NULL,
         otp_failed_attempts = 0,
         cancel_reason = $3
     WHERE id = $1
       AND driver_id = $2
       AND status = 'accepted'
     RETURNING *`,
    [bookingId, driverId, reason ? String(reason).trim().slice(0, 300) : null]
  );
  return result.rows[0];
};

// --------------------------------------------------
// RAZORPAY WEBHOOK ATOMIC PAYMENT SETTLEMENT
// --------------------------------------------------

export const markBookingOnlinePaymentPaidByOrderId = async (orderId, transactionId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET payment_status = 'paid',
         payment_method = 'online',
         payment_transaction_id = $1,
         paid_at = COALESCE(paid_at, NOW())
     WHERE payment_order_id = $2
       AND status != 'cancelled'
       AND payment_status != 'paid'
     RETURNING *`,
    [transactionId, orderId]
  );
  return result.rows[0];
};
