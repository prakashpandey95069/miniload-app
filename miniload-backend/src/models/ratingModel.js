import pool from '../config/db.js';

export const createRating = async ({ bookingId, customerId, driverId, rating, comment }) => {
  const result = await pool.query(
    `INSERT INTO ratings (booking_id, customer_id, driver_id, rating, comment)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [bookingId, customerId, driverId, rating, comment || null]
  );
  return result.rows[0];
};

export const getRatingByBooking = async (bookingId) => {
  const result = await pool.query('SELECT * FROM ratings WHERE booking_id = $1', [bookingId]);
  return result.rows[0];
};

export const getDriverRatingSummary = async (driverId) => {
  const result = await pool.query(
    `SELECT 
       COUNT(*)::int AS rating_count, 
       COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS avg_rating
     FROM ratings WHERE driver_id = $1`,
    [driverId]
  );
  return result.rows[0];
};

export const getRecentDriverReviews = async (driverId, limit = 3) => {
  const result = await pool.query(
    `SELECT id, rating, comment, created_at
     FROM ratings
     WHERE driver_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [driverId, limit]
  );
  return result.rows;
};