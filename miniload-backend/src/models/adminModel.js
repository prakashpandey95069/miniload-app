import pool from '../config/db.js';

export const getPlatformStats = async () => {
  const [summaryRes, vehicleRes] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE role = 'customer') AS total_customers,
        (SELECT COUNT(*)::int FROM users WHERE role = 'driver') AS total_drivers,
        (SELECT COUNT(*)::int FROM users WHERE role = 'driver' AND is_verified = true AND verification_status = 'approved') AS verified_drivers,
        (SELECT COUNT(*)::int FROM users WHERE role = 'driver' AND verification_status = 'pending') AS pending_drivers,
        (SELECT COUNT(*)::int FROM bookings) AS total_bookings,
        (SELECT COUNT(*)::int FROM bookings WHERE status NOT IN ('delivered', 'cancelled')) AS active_bookings,
        (SELECT COUNT(*)::int FROM bookings WHERE status = 'pending') AS pending_bookings,
        (SELECT COUNT(*)::int FROM bookings WHERE status = 'delivered') AS delivered_bookings,
        (SELECT COUNT(*)::int FROM bookings WHERE status = 'cancelled') AS cancelled_bookings,
        (SELECT COALESCE(SUM(estimated_fare), 0)::int FROM bookings WHERE status = 'delivered' OR payment_status = 'paid') AS total_revenue,
        (SELECT COALESCE(SUM(estimated_fare), 0)::int FROM bookings WHERE payment_status = 'paid') AS collected_revenue,
        (SELECT COALESCE(SUM(estimated_fare), 0)::int FROM bookings WHERE status = 'delivered' AND payment_status != 'paid') AS pending_revenue,
        (SELECT COUNT(*)::int FROM ratings) AS total_ratings,
        (SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) FROM ratings) AS avg_driver_rating
    `),
    pool.query(`
      SELECT
        vehicle_type,
        COUNT(*)::int AS booking_count,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_count,
        COALESCE(SUM(CASE WHEN status = 'delivered' OR payment_status = 'paid' THEN estimated_fare ELSE 0 END), 0)::int AS revenue
      FROM bookings
      GROUP BY vehicle_type
      ORDER BY booking_count DESC
    `),
  ]);

  const summary = summaryRes.rows[0] || {};
  return {
    ...summary,
    vehicle_breakdown: vehicleRes.rows || [],
  };
};

export const getRecentBookings = async (limit = 100) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
  const result = await pool.query(
    `SELECT
       b.id,
       b.status,
       b.estimated_fare,
       b.referral_discount,
       b.vehicle_type,
       b.goods_category,
       b.approx_weight,
       b.payment_status,
       b.payment_method,
       b.pickup_address,
       b.drop_address,
       b.created_at,
       b.driver_id,
       c.name AS customer_name,
       c.phone AS customer_phone,
       d.name AS driver_name,
       d.phone AS driver_phone
     FROM bookings b
     JOIN users c ON b.customer_id = c.id
     LEFT JOIN users d ON b.driver_id = d.id
     ORDER BY b.created_at DESC
     LIMIT $1`,
    [safeLimit]
  );
  return result.rows;
};

export const getPendingDrivers = async () => {
  const result = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.phone,
       u.created_at,
       k.license_number,
       k.vehicle_type,
       k.vehicle_number,
       k.id_proof_type,
       k.id_proof_number,
       k.license_image_data,
       k.rc_image_data,
       k.submitted_at AS kyc_submitted_at
     FROM users u
     LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id
     WHERE u.role = 'driver' AND u.verification_status = 'pending'
     ORDER BY u.created_at ASC`
  );
  return result.rows;
};

export const getAllDrivers = async () => {
  const result = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.phone,
       u.is_verified,
       u.verification_status,
       u.created_at,
       k.license_number,
       k.vehicle_type,
       k.vehicle_number,
       k.id_proof_type,
       k.id_proof_number,
       k.license_image_data,
       k.rc_image_data,
       k.review_notes,
       k.submitted_at AS kyc_submitted_at,
       (SELECT COUNT(*)::int FROM bookings b WHERE b.driver_id = u.id AND b.status = 'delivered') AS completed_trips,
       (SELECT COUNT(*)::int FROM bookings b WHERE b.driver_id = u.id AND b.status IN ('accepted', 'picked_up')) AS active_trips,
       (SELECT COUNT(*)::int FROM ratings r WHERE r.driver_id = u.id) AS rating_count,
       (SELECT COALESCE(ROUND(AVG(r.rating)::numeric, 1), 0) FROM ratings r WHERE r.driver_id = u.id) AS avg_rating
     FROM users u
     LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id
     WHERE u.role = 'driver'
     ORDER BY
       CASE u.verification_status
         WHEN 'pending' THEN 0
         WHEN 'approved' THEN 1
         ELSE 2
       END,
       u.created_at DESC`
  );
  return result.rows;
};

export const getAllCustomers = async () => {
  const result = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.phone,
       u.referral_code,
       COALESCE(u.referral_credits, 0)::int AS referral_credits,
       u.created_at,
       (SELECT COUNT(*)::int FROM bookings b WHERE b.customer_id = u.id) AS total_bookings,
       (SELECT COUNT(*)::int FROM bookings b WHERE b.customer_id = u.id AND b.status = 'delivered') AS delivered_bookings,
       (SELECT COALESCE(SUM(b.estimated_fare), 0)::int FROM bookings b WHERE b.customer_id = u.id AND (b.status = 'delivered' OR b.payment_status = 'paid')) AS total_spent
     FROM users u
     WHERE u.role = 'customer'
     ORDER BY u.created_at DESC`
  );
  return result.rows;
};

export const approveDriver = async (driverId) => {
  const result = await pool.query(
    `UPDATE users
     SET is_verified = true, verification_status = 'approved'
     WHERE id = $1 AND role = 'driver'
     RETURNING id, name, email`,
    [driverId]
  );
  return result.rows[0];
};

export const rejectDriver = async (driverId) => {
  const result = await pool.query(
    `UPDATE users
     SET is_verified = false, verification_status = 'rejected'
     WHERE id = $1 AND role = 'driver'
     RETURNING id, name, email`,
    [driverId]
  );
  return result.rows[0];
};