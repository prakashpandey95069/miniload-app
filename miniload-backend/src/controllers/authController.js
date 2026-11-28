import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  createUser,
  findUserByEmail,
  findUserByPhone,
  findUserWithPasswordById,
  updateUserPassword,
} from '../models/userModel.js';
import {
  ensureUserReferralCode,
  findUserByReferralCode,
} from '../models/referralModel.js';
import {
  normalizeReferralCode,
  redeemReferralForUser,
} from './referralController.js';

// Public registration only allows customer or driver roles — never admin
const PUBLIC_ALLOWED_ROLES = ['customer', 'driver'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Pre-computed dummy hash used to keep failed login timing consistent when user does not exist
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('miniload-timing-guard', 10);

// Account-level brute-force lockout guard (5 consecutive failures -> 5 min cooldown)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;
const failedLoginTracker = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of failedLoginTracker.entries()) {
    if (entry.expiresAt <= now) {
      failedLoginTracker.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

const getLockoutRemainingSeconds = (accountKey) => {
  const entry = failedLoginTracker.get(accountKey);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockedUntil && entry.lockedUntil > now) {
    return Math.ceil((entry.lockedUntil - now) / 1000);
  }
  if (entry.expiresAt <= now) {
    failedLoginTracker.delete(accountKey);
  }
  return 0;
};

const recordFailedAttempt = (accountKey) => {
  const now = Date.now();
  const current = failedLoginTracker.get(accountKey);
  const count = current && current.expiresAt > now ? current.count + 1 : 1;
  const lockedUntil = count >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_WINDOW_MS : 0;
  failedLoginTracker.set(accountKey, {
    count,
    lockedUntil,
    expiresAt: now + LOCKOUT_WINDOW_MS,
  });
  return {
    count,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - count),
    lockedSeconds: lockedUntil ? Math.ceil((lockedUntil - now) / 1000) : 0,
  };
};

// 1. REGISTER USER
export const registerUser = async (req, res) => {
  const { name, email, password, role, phone, referralCode } = req.body || {};

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      message: 'Please provide all required fields: name, email, and password.',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: 'Please provide a valid email address.' });
  }

  if (password.length < 6) {
    return res.status(400).json({
      message: 'Password must be at least 6 characters long.',
    });
  }

  if (role && !PUBLIC_ALLOWED_ROLES.includes(role)) {
    return res.status(403).json({
      message: 'Public registration is restricted to customer and driver accounts.',
    });
  }

  const finalRole = role && PUBLIC_ALLOWED_ROLES.includes(role) ? role : 'customer';
  const cleanName = name.trim().slice(0, 100);
  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 20) : null;
  const cleanReferralCode = normalizeReferralCode(referralCode);

  try {
    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    if (cleanReferralCode) {
      const referrer = await findUserByReferralCode(cleanReferralCode);
      if (!referrer) {
        return res.status(400).json({
          message: 'Referral code not found. Leave it blank or check the code with your friend.',
        });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await createUser(
      cleanName,
      normalizedEmail,
      hashedPassword,
      finalRole,
      cleanPhone
    );

    const ownReferral = await ensureUserReferralCode(newUser.id).catch(() => null);
    let referralApplied = null;

    if (cleanReferralCode) {
      const redeem = await redeemReferralForUser({
        refereeId: newUser.id,
        refereeName: newUser.name,
        rawCode: cleanReferralCode,
        io: req.app.get('io'),
      });
      if (redeem.ok) {
        referralApplied = {
          code: redeem.referralCode,
          rewardAmount: redeem.refereeReward,
        };
      }
    }

    res.status(201).json({
      message: referralApplied
        ? `Account created! ₹${referralApplied.rewardAmount} referral credit added.`
        : 'Account created successfully.',
      user: {
        ...newUser,
        referral_code: ownReferral?.referral_code || null,
      },
      referralApplied,
    });
  } catch (error) {
    console.error('Register Error:', error);
    res.status(500).json({ message: 'Server error during registration' });
  }
};

// 2. LOGIN USER (EMAIL OR PHONE + REMEMBER ME + LOCKOUT GUARD)
export const loginUser = async (req, res) => {
  const { identifier, email, password, rememberMe } = req.body || {};
  const rawIdentifier =
    typeof identifier === 'string' && identifier.trim()
      ? identifier.trim()
      : typeof email === 'string'
      ? email.trim()
      : '';

  if (!rawIdentifier || typeof password !== 'string' || !password) {
    return res.status(400).json({
      message: 'Please enter your email or phone number and password.',
    });
  }

  const isEmailInput = rawIdentifier.includes('@');
  const normalizedKey = isEmailInput
    ? `email:${rawIdentifier.toLowerCase()}`
    : `phone:${rawIdentifier.replace(/\D/g, '').slice(-10)}`;

  const lockedSeconds = getLockoutRemainingSeconds(normalizedKey);
  if (lockedSeconds > 0) {
    const mins = Math.ceil(lockedSeconds / 60);
    res.setHeader('Retry-After', String(lockedSeconds));
    return res.status(429).json({
      message: `Too many failed sign-in attempts. Please wait ${mins} ${mins === 1 ? 'minute' : 'minutes'} and try again.`,
      retryAfterSeconds: lockedSeconds,
    });
  }

  try {
    let user = null;
    if (isEmailInput) {
      user = await findUserByEmail(rawIdentifier.toLowerCase());
    } else {
      const digits = rawIdentifier.replace(/\D/g, '');
      if (digits.length >= 7) {
        user = await findUserByPhone(digits);
      }
    }

    const passwordHash = user?.password || DUMMY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(password, passwordHash);

    if (!user || !isMatch) {
      const attemptState = recordFailedAttempt(normalizedKey);
      if (attemptState.lockedSeconds > 0) {
        res.setHeader('Retry-After', String(attemptState.lockedSeconds));
        return res.status(429).json({
          message: 'Too many failed sign-in attempts. Please wait 5 minutes before trying again.',
          retryAfterSeconds: attemptState.lockedSeconds,
        });
      }
      return res.status(401).json({
        message: 'Invalid email/phone or password.',
      });
    }

    failedLoginTracker.delete(normalizedKey);

    const staySignedIn = rememberMe !== false;
    const expiresIn = staySignedIn ? '7d' : '8h';

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn }
    );

    const referralInfo = await ensureUserReferralCode(user.id).catch(() => null);

    res.status(200).json({
      message: 'Login successful',
      token,
      expiresIn,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || null,
        role: user.role,
        is_verified: Boolean(user.is_verified),
        verification_status:
          user.verification_status || (user.is_verified ? 'approved' : 'pending'),
        referral_code: referralInfo?.referral_code || user.referral_code || null,
        referral_credits:
          Number(referralInfo?.referral_credits ?? user.referral_credits) || 0,
      },
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
};

// 3. CHANGE PASSWORD (AUTHENTICATED)
export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};

  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    !currentPassword ||
    !newPassword
  ) {
    return res.status(400).json({
      message: 'Please provide both your current password and a new password.',
    });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({
      message: 'New password must be at least 6 characters long.',
    });
  }

  if (newPassword.length > 128) {
    return res.status(400).json({
      message: 'New password is too long.',
    });
  }

  if (currentPassword === newPassword) {
    return res.status(400).json({
      message: 'New password must be different from your current password.',
    });
  }

  try {
    const user = await findUserWithPasswordById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    const validCurrent = await bcrypt.compare(currentPassword, user.password);
    if (!validCurrent) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);
    await updateUserPassword(user.id, hashed);

    return res.status(200).json({
      message: 'Password updated successfully.',
    });
  } catch (error) {
    console.error('Change Password Error:', error);
    return res.status(500).json({ message: 'Server error updating password.' });
  }
};