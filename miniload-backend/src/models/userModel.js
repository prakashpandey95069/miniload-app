import pool from '../config/db.js';

export const createUser = async (name, email, hashedPassword, role, phone) => {
  const finalRole = role || 'customer';
  const isVerified = finalRole === 'driver' ? false : true; // sirf drivers ko verification chahiye

  const result = await pool.query(
    `INSERT INTO users (name, email, password, role, phone, is_verified) 
     VALUES ($1, $2, $3, $4, $5, $6) 
     RETURNING id, name, email, role, phone, is_verified, created_at`,
    [name, email, hashedPassword, finalRole, phone, isVerified]
  );
  return result.rows[0];
};

export const createAdminUser = async (name, email, hashedPassword, phone) => {
  const result = await pool.query(
    `INSERT INTO users (name, email, password, role, phone, is_verified, verification_status)
     VALUES ($1, $2, $3, 'admin', $4, true, 'approved')
     RETURNING id, name, email, role, phone, is_verified, verification_status, created_at`,
    [name, email, hashedPassword, phone]
  );
  return result.rows[0];
};

export const findUserByEmail = async (email) => {
  const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  return result.rows[0];
};

export const findUserByPhone = async (digitsOnly) => {
  const cleanDigits = String(digitsOnly || '').replace(/\D/g, '');
  if (cleanDigits.length < 7) return null;
  const lastTen = cleanDigits.slice(-10);

  const result = await pool.query(
    `SELECT *
     FROM users
     WHERE REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $1
        OR RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $2
     ORDER BY id ASC
     LIMIT 1`,
    [cleanDigits, lastTen]
  );
  return result.rows[0];
};

export const findUserById = async (id) => {
  const result = await pool.query(
    'SELECT id, name, email, role, phone, is_verified, verification_status, COALESCE(pending_penalty_inr, 0)::int AS pending_penalty_inr, COALESCE(token_version, 1) AS token_version, created_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0];
};

export const addUserPendingPenalty = async (userId, amountInr) => {
  const safeAmount = Math.max(0, Math.round(Number(amountInr) || 0));
  if (safeAmount <= 0) return null;
  const result = await pool.query(
    `UPDATE users
     SET pending_penalty_inr = COALESCE(pending_penalty_inr, 0) + $1
     WHERE id = $2
     RETURNING id, pending_penalty_inr`,
    [safeAmount, Number(userId)]
  );
  return result.rows[0] || null;
};

export const getUserPendingPenalty = async (userId) => {
  const result = await pool.query(
    `SELECT COALESCE(pending_penalty_inr, 0)::int AS pending_penalty_inr
     FROM users
     WHERE id = $1`,
    [Number(userId)]
  );
  return Number(result.rows[0]?.pending_penalty_inr) || 0;
};

export const consumeUserPendingPenalty = async (userId, amountInr) => {
  const safeAmount = Math.max(0, Math.round(Number(amountInr) || 0));
  if (safeAmount <= 0) return null;
  const result = await pool.query(
    `UPDATE users
     SET pending_penalty_inr = GREATEST(0, COALESCE(pending_penalty_inr, 0) - $1)
     WHERE id = $2 AND COALESCE(pending_penalty_inr, 0) >= $1
     RETURNING id, pending_penalty_inr`,
    [safeAmount, Number(userId)]
  );
  return result.rows[0] || null;
};

export const findUserWithPasswordById = async (id) => {
  const result = await pool.query(
    'SELECT id, name, email, password, role, phone, is_verified, COALESCE(token_version, 1) AS token_version FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0];
};

export const updateUserPassword = async (id, hashedPassword) => {
  const result = await pool.query(
    'UPDATE users SET password = $1, token_version = COALESCE(token_version, 1) + 1 WHERE id = $2 RETURNING id, email, token_version',
    [hashedPassword, id]
  );
  return result.rows[0];
};

export const incrementUserTokenVersion = async (id) => {
  const result = await pool.query(
    'UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = $1 RETURNING id, token_version',
    [id]
  );
  return result.rows[0];
};

export const updateDriverLocation = async (driverId, latitude, longitude) => {
  const result = await pool.query(
    `UPDATE users
     SET latitude = $1,
         longitude = $2,
         location_updated_at = NOW()
     WHERE id = $3
       AND role = 'driver'
       AND is_verified = true
     RETURNING id, name, latitude, longitude, location_updated_at`,
    [latitude, longitude, driverId]
  );

  return result.rows[0];
};