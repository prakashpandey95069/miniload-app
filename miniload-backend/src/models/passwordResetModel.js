import pool from '../config/db.js';

export const createPasswordResetToken = async ({
  userId,
  codeHash,
  expiresAt,
  issuedBy = 'self',
}) => {
  await pool.query(
    `UPDATE password_reset_tokens
     SET used_at = NOW()
     WHERE user_id = $1 AND used_at IS NULL`,
    [userId]
  );

  const result = await pool.query(
    `INSERT INTO password_reset_tokens (user_id, code_hash, expires_at, issued_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, expires_at, attempts, issued_by, created_at`,
    [userId, codeHash, expiresAt, issuedBy]
  );

  return result.rows[0];
};

export const findLatestActiveResetToken = async (userId) => {
  const result = await pool.query(
    `SELECT id, user_id, code_hash, expires_at, attempts, used_at, issued_by, created_at
     FROM password_reset_tokens
     WHERE user_id = $1 AND used_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
};

export const incrementResetTokenAttempts = async (tokenId) => {
  const result = await pool.query(
    `UPDATE password_reset_tokens
     SET attempts = COALESCE(attempts, 0) + 1
     WHERE id = $1
     RETURNING id, attempts`,
    [tokenId]
  );
  return result.rows[0] || null;
};

export const markResetTokenUsed = async (tokenId) => {
  const result = await pool.query(
    `UPDATE password_reset_tokens
     SET used_at = NOW()
     WHERE id = $1
     RETURNING id, used_at`,
    [tokenId]
  );
  return result.rows[0] || null;
};

export const replaceRecoveryCodes = async (userId, codeHashes) => {
  await pool.query(
    `DELETE FROM user_recovery_codes WHERE user_id = $1`,
    [userId]
  );

  const inserted = [];
  for (const hash of codeHashes) {
    const res = await pool.query(
      `INSERT INTO user_recovery_codes (user_id, code_hash)
       VALUES ($1, $2)
       RETURNING id, created_at`,
      [userId, hash]
    );
    if (res.rows[0]) {
      inserted.push(res.rows[0]);
    }
  }
  return inserted;
};

export const listUnusedRecoveryCodes = async (userId) => {
  const result = await pool.query(
    `SELECT id, user_id, code_hash, created_at
     FROM user_recovery_codes
     WHERE user_id = $1 AND used_at IS NULL
     ORDER BY id ASC`,
    [userId]
  );
  return result.rows;
};

export const getRecoveryCodeStats = async (userId) => {
  const result = await pool.query(
    `SELECT
       COUNT(*)::INTEGER AS total_count,
       COUNT(*) FILTER (WHERE used_at IS NULL)::INTEGER AS remaining_count,
       MAX(created_at) AS last_generated_at
     FROM user_recovery_codes
     WHERE user_id = $1`,
    [userId]
  );
  const row = result.rows[0] || {};
  return {
    totalCount: Number(row.total_count) || 0,
    remainingCount: Number(row.remaining_count) || 0,
    lastGeneratedAt: row.last_generated_at || null,
  };
};

export const markRecoveryCodeUsed = async (codeId) => {
  const result = await pool.query(
    `UPDATE user_recovery_codes
     SET used_at = NOW()
     WHERE id = $1 AND used_at IS NULL
     RETURNING id, used_at`,
    [codeId]
  );
  return result.rows[0] || null;
};
