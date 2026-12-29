import pool from '../config/db.js';

export const saveTripChatMessage = async ({
  bookingId,
  senderId,
  senderRole,
  senderName,
  text,
  redacted = false,
}) => {
  const result = await pool.query(
    `INSERT INTO trip_chat_messages
      (booking_id, sender_id, sender_role, sender_name, message_text, redacted)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, booking_id, sender_id, sender_role, sender_name, message_text, redacted, created_at`,
    [
      Number(bookingId),
      Number(senderId),
      senderRole,
      senderName,
      text,
      Boolean(redacted),
    ]
  );

  const row = result.rows[0];
  return {
    id: String(row.id),
    bookingId: Number(row.booking_id),
    senderId: Number(row.sender_id),
    senderRole: row.sender_role,
    senderName: row.sender_name,
    text: row.message_text,
    redacted: Boolean(row.redacted),
    createdAt: row.created_at,
  };
};

export const getTripChatMessages = async (bookingId, limit = 50) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const result = await pool.query(
    `SELECT id, booking_id, sender_id, sender_role, sender_name, message_text, redacted, created_at
     FROM trip_chat_messages
     WHERE booking_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [Number(bookingId), safeLimit]
  );

  return result.rows.reverse().map((row) => ({
    id: String(row.id),
    bookingId: Number(row.booking_id),
    senderId: Number(row.sender_id),
    senderRole: row.sender_role,
    senderName: row.sender_name,
    text: row.message_text,
    redacted: Boolean(row.redacted),
    createdAt: row.created_at,
  }));
};
