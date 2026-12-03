import pool from '../config/db.js';

export const getSavedAddressesByUser = async (userId) => {
  const result = await pool.query(
    `SELECT *
     FROM saved_addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, updated_at DESC, id DESC`,
    [userId]
  );
  return result.rows;
};

export const createSavedAddress = async ({
  userId,
  label,
  tag,
  address,
  latitude,
  longitude,
  pincode = null,
  contactName = null,
  contactPhone = null,
  isDefault = false,
}) => {
  if (isDefault) {
    await pool.query(
      `UPDATE saved_addresses SET is_default = FALSE WHERE user_id = $1`,
      [userId]
    );
  }

  const result = await pool.query(
    `INSERT INTO saved_addresses
      (user_id, label, tag, address, latitude, longitude, pincode, contact_name, contact_phone, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      userId,
      label,
      tag,
      address,
      latitude,
      longitude,
      pincode,
      contactName,
      contactPhone,
      Boolean(isDefault),
    ]
  );

  return result.rows[0];
};

export const updateSavedAddress = async (
  id,
  userId,
  {
    label,
    tag,
    address,
    latitude,
    longitude,
    pincode = null,
    contactName = null,
    contactPhone = null,
    isDefault = false,
  }
) => {
  if (isDefault) {
    await pool.query(
      `UPDATE saved_addresses SET is_default = FALSE WHERE user_id = $1`,
      [userId]
    );
  }

  const result = await pool.query(
    `UPDATE saved_addresses
     SET label = $1,
         tag = $2,
         address = $3,
         latitude = $4,
         longitude = $5,
         pincode = $6,
         contact_name = $7,
         contact_phone = $8,
         is_default = $9,
         updated_at = NOW()
     WHERE id = $10 AND user_id = $11
     RETURNING *`,
    [
      label,
      tag,
      address,
      latitude,
      longitude,
      pincode,
      contactName,
      contactPhone,
      Boolean(isDefault),
      id,
      userId,
    ]
  );

  return result.rows[0];
};

export const deleteSavedAddress = async (id, userId) => {
  const result = await pool.query(
    `DELETE FROM saved_addresses
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, userId]
  );
  return result.rows[0];
};
