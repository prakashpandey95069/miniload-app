import pool from '../config/db.js';

export const createSupportTicket = async ({
  bookingId = null,
  userId,
  userRole,
  category = 'general',
  subject,
  description,
}) => {
  const result = await pool.query(
    `INSERT INTO support_tickets
      (booking_id, user_id, user_role, category, subject, description)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      bookingId ? Number(bookingId) : null,
      Number(userId),
      String(userRole || 'customer'),
      String(category || 'general'),
      String(subject).slice(0, 160),
      String(description).slice(0, 2000),
    ]
  );
  return result.rows[0];
};

export const getSupportTicketsByUser = async (userId) => {
  const result = await pool.query(
    `SELECT t.*, b.vehicle_type, b.estimated_fare, b.status AS booking_status
     FROM support_tickets t
     LEFT JOIN bookings b ON b.id = t.booking_id
     WHERE t.user_id = $1
     ORDER BY t.created_at DESC
     LIMIT 100`,
    [Number(userId)]
  );
  return result.rows;
};

export const getAllSupportTickets = async () => {
  const result = await pool.query(
    `SELECT t.*,
            u.name AS user_name,
            u.email AS user_email,
            u.phone AS user_phone,
            b.vehicle_type,
            b.estimated_fare,
            b.status AS booking_status
     FROM support_tickets t
     JOIN users u ON u.id = t.user_id
     LEFT JOIN bookings b ON b.id = t.booking_id
     ORDER BY
       CASE t.status
         WHEN 'open' THEN 1
         WHEN 'in_review' THEN 2
         ELSE 3
       END,
       t.created_at DESC
     LIMIT 200`
  );
  return result.rows;
};

export const updateSupportTicketStatus = async (ticketId, { status, resolutionNote }) => {
  const result = await pool.query(
    `UPDATE support_tickets
     SET status = $1,
         resolution_note = COALESCE($2, resolution_note),
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [String(status), resolutionNote ?? null, Number(ticketId)]
  );
  return result.rows[0] || null;
};
