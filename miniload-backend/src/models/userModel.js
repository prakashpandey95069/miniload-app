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

export const findUserByEmail = async (email) => {
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return result.rows[0];
};

export const findUserById = async (id) => {
  const result = await pool.query(
    'SELECT id, name, email, role, phone, is_verified FROM users WHERE id = $1',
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