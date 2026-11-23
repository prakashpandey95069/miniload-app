import pool from '../config/db.js';

export const getPlatformStats = async () => {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'customer') AS total_customers,
      (SELECT COUNT(*) FROM users WHERE role = 'driver') AS total_drivers,
      (SELECT COUNT(*) FROM bookings WHERE status != 'delivered') AS active_bookings,
      (SELECT COUNT(*) FROM bookings WHERE status = 'pending') AS pending_bookings
  `);
  return result.rows[0];
};

export const getRecentBookings = async (limit = 15) => {
  const result = await pool.query(
    `SELECT 
       b.id, b.status, b.estimated_fare, b.pickup_address, b.drop_address, b.created_at,
       c.name AS customer_name,
       d.name AS driver_name
     FROM bookings b
     JOIN users c ON b.customer_id = c.id
     LEFT JOIN users d ON b.driver_id = d.id
     ORDER BY b.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
};
export const getPendingDrivers = async () => {
  const result = await pool.query(
    `SELECT id, name, email, phone, created_at 
     FROM users 
     WHERE role = 'driver' AND verification_status = 'pending' 
     ORDER BY created_at ASC`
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
  // Ab DELETE nahi karte — sirf status update karte hain, account safe rehta hai
  const result = await pool.query(
    `UPDATE users 
     SET is_verified = false, verification_status = 'rejected' 
     WHERE id = $1 AND role = 'driver' 
     RETURNING id, name, email`,
    [driverId]
  );
  return result.rows[0];
};