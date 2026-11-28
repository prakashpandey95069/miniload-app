import crypto from 'crypto';
import pool from '../config/db.js';

export const REFERRER_REWARD_INR = 100;
export const REFEREE_REWARD_INR = 75;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generateRandomCode = () => {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `ML${suffix}`;
};

export const ensureUserReferralCode = async (userId) => {
  const existing = await pool.query(
    `SELECT id, name, email, role, phone, is_verified, referral_code, referred_by_user_id, referral_credits
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const user = existing.rows[0];
  if (!user) return null;

  if (user.referral_code) {
    return {
      id: user.id,
      referral_code: user.referral_code,
      referral_credits: Number(user.referral_credits) || 0,
      referred_by_user_id: user.referred_by_user_id || null,
    };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateRandomCode();
    try {
      const updated = await pool.query(
        `UPDATE users SET referral_code = $1 WHERE id = $2 AND referral_code IS NULL
         RETURNING id, referral_code, referral_credits, referred_by_user_id`,
        [candidate, userId]
      );
      if (updated.rows[0]) {
        return {
          id: updated.rows[0].id,
          referral_code: updated.rows[0].referral_code,
          referral_credits: Number(updated.rows[0].referral_credits) || 0,
          referred_by_user_id: updated.rows[0].referred_by_user_id || null,
        };
      }
    } catch (err) {
      // Retry on unique constraint collision
      if (attempt === 4) throw err;
    }
  }

  return null;
};

export const findUserByReferralCode = async (code) => {
  const result = await pool.query(
    `SELECT id, name, role, referral_code, referral_credits
     FROM users WHERE UPPER(referral_code) = UPPER($1)`,
    [code]
  );
  return result.rows[0] || null;
};

export const applyReferralCreditsAtomic = async ({
  referrerId,
  refereeId,
  referralCode,
  referrerReward = REFERRER_REWARD_INR,
  refereeReward = REFEREE_REWARD_INR,
}) => {
  // Atomically mark referee as referred & add welcome bonus (only once!)
  const refereeUpdate = await pool.query(
    `UPDATE users
     SET referred_by_user_id = $1, referral_credits = COALESCE(referral_credits, 0) + $2
     WHERE id = $3 AND referred_by_user_id IS NULL
     RETURNING id, referred_by_user_id, referral_credits`,
    [referrerId, refereeReward, refereeId]
  );

  if (!refereeUpdate.rows[0]) {
    return null;
  }

  // Record referral entry
  const referralRow = await pool.query(
    `INSERT INTO referrals (referrer_id, referee_id, referral_code, referrer_reward, referee_reward)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (referee_id) DO NOTHING
     RETURNING *`,
    [referrerId, refereeId, referralCode, referrerReward, refereeReward]
  );

  if (!referralRow.rows[0]) {
    return null;
  }

  // Credit referrer account
  await pool.query(
    `UPDATE users
     SET referral_credits = COALESCE(referral_credits, 0) + $1 WHERE id = $2
     RETURNING id, referral_credits`,
    [referrerReward, referrerId]
  );

  return {
    referral: referralRow.rows[0],
    refereeCredits: Number(refereeUpdate.rows[0].referral_credits) || 0,
  };
};

export const getReferralsByReferrer = async (referrerId) => {
  const result = await pool.query(
    `SELECT
       r.id,
       u.name AS referee_name,
       u.role AS referee_role,
       r.referrer_reward,
       r.status,
       r.created_at
     FROM referrals r JOIN users u ON u.id = r.referee_id WHERE r.referrer_id = $1
     ORDER BY r.created_at DESC`,
    [referrerId]
  );
  return result.rows;
};

export const getReferralReceivedByUser = async (refereeId) => {
  const result = await pool.query(
    `SELECT
       r.id,
       u.name AS referrer_name,
       r.referral_code,
       r.referee_reward,
       r.created_at
     FROM referrals r JOIN users u ON u.id = r.referrer_id WHERE r.referee_id = $1`,
    [refereeId]
  );
  return result.rows[0] || null;
};

export const getTotalReferralDiscountUsed = async (customerId) => {
  const result = await pool.query(
    `SELECT COALESCE(SUM(referral_discount), 0) AS total_used
     FROM bookings
     WHERE customer_id = $1 AND status != 'cancelled'`,
    [customerId]
  );
  return Number(result.rows[0]?.total_used) || 0;
};

export const deductUserReferralCredits = async (userId, amount) => {
  const safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
  if (safeAmount <= 0) return null;

  const result = await pool.query(
    `UPDATE users
     SET referral_credits = referral_credits - $1 WHERE id = $2 AND COALESCE(referral_credits, 0) >= $1
     RETURNING id, referral_credits`,
    [safeAmount, userId]
  );
  return result.rows[0] || null;
};

export const refundUserReferralCredits = async (userId, amount) => {
  const safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
  if (safeAmount <= 0) return null;

  const result = await pool.query(
    `UPDATE users
     SET referral_credits = COALESCE(referral_credits, 0) + $1 WHERE id = $2
     RETURNING id, referral_credits`,
    [safeAmount, userId]
  );
  return result.rows[0] || null;
};
