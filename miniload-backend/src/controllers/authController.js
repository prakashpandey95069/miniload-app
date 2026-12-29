import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import {
  createUser,
  createAdminUser,
  findUserByEmail,
  findUserByPhone,
  findUserById,
  findUserWithPasswordById,
  updateUserPassword,
  incrementUserTokenVersion,
} from '../models/userModel.js';
import {
  ensureUserReferralCode,
  findUserByReferralCode,
} from '../models/referralModel.js';
import {
  createPasswordResetToken,
  findLatestActiveResetToken,
  incrementResetTokenAttempts,
  markResetTokenUsed,
  replaceRecoveryCodes,
  listUnusedRecoveryCodes,
  getRecoveryCodeStats,
  markRecoveryCodeUsed,
} from '../models/passwordResetModel.js';
import {
  normalizeReferralCode,
  redeemReferralForUser,
} from './referralController.js';
import { SESSION_COOKIE_NAME } from '../middlewares/authMiddleware.js';

// Public registration only allows customer or driver roles — never admin
const PUBLIC_ALLOWED_ROLES = ['customer', 'driver'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECOVERY_CODE_COUNT = 6;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_RESET_OTP_ATTEMPTS = 5;

// Pre-computed dummy hash used to keep failed login timing consistent when user does not exist
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('miniload-timing-guard', 10);

// Account-level brute-force lockout guard (5 consecutive failures -> 5 min cooldown; 15 min for admin registration)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;
const ADMIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MIN_ADMIN_SECRET_LENGTH = 16;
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

const recordFailedAttempt = (accountKey, lockoutWindowMs = LOCKOUT_WINDOW_MS) => {
  const now = Date.now();
  const current = failedLoginTracker.get(accountKey);
  const count = current && current.expiresAt > now ? current.count + 1 : 1;
  const lockedUntil = count >= MAX_FAILED_ATTEMPTS ? now + lockoutWindowMs : 0;
  failedLoginTracker.set(accountKey, {
    count,
    lockedUntil,
    expiresAt: now + lockoutWindowMs,
  });
  return {
    count,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - count),
    lockedSeconds: lockedUntil ? Math.ceil((lockedUntil - now) / 1000) : 0,
  };
};

// Password policy for new accounts, password changes, and password resets
const validateNewPassword = (password) => {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
};

// Stricter password policy for admin accounts
const validateAdminPassword = (password) => {
  if (typeof password !== 'string' || password.length < 12) {
    return 'Admin password must be at least 12 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return 'Admin password must include uppercase, lowercase, a number, and a special character.';
  }
  return null;
};

const getAdminRegistrationConfig = () => {
  const rawSecret = (process.env.ADMIN_REGISTER_SECRET || '').trim();
  const allowedEmails = (process.env.ADMIN_ALLOWED_EMAILS || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry && EMAIL_REGEX.test(entry));

  const secretConfigured = rawSecret.length >= MIN_ADMIN_SECRET_LENGTH;
  return {
    enabled: secretConfigured,
    secretMisconfigured: rawSecret.length > 0 && !secretConfigured,
    configuredSecret: secretConfigured ? rawSecret : '',
    allowedEmails,
  };
};

const timingSafeSecretEqual = (provided, expected) => {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) {
    return false;
  }
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
};

const isSecureRequest = (req) => {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return Boolean(req.secure || proto === 'https');
};

const buildSessionCookieHeader = (req, token, maxAgeSeconds) => {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
};

const buildClearSessionCookieHeader = (req) => {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
};

const signAccessToken = (user, staySignedIn = true) => {
  const expiresIn = staySignedIn ? '7d' : '8h';
  const maxAgeSeconds = staySignedIn ? 7 * 24 * 60 * 60 : 8 * 60 * 60;
  const token = jwt.sign(
    {
      id: user.id,
      role: user.role,
      tv: Number(user.token_version) || 1,
    },
    process.env.JWT_SECRET,
    { expiresIn }
  );
  return { token, expiresIn, maxAgeSeconds };
};

const hashResetSecret = (userId, normalizedCode) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(`${userId}:${normalizedCode}`)
    .digest('hex');

const timingSafeHashEqual = (aHex, bHex) => {
  if (typeof aHex !== 'string' || typeof bHex !== 'string') return false;
  const aBuf = Buffer.from(aHex, 'utf8');
  const bBuf = Buffer.from(bHex, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
};

const normalizeRecoveryCodeInput = (value) =>
  String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^ML/, '');

const generateRecoveryCode = () => {
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    const idx = crypto.randomInt(0, RECOVERY_ALPHABET.length);
    raw += RECOVERY_ALPHABET[idx];
  }
  return `ML-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
};

const findUserByIdentifier = async (rawIdentifier) => {
  const trimmed = String(rawIdentifier || '').trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    return findUserByEmail(trimmed.toLowerCase());
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7) {
    return findUserByPhone(digits);
  }
  return null;
};

const sendPasswordResetEmail = async ({ toEmail, userName, code }) => {
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendApiKey || !toEmail) {
    return { delivered: false, channel: 'none' };
  }

  const from = (process.env.MAIL_FROM || 'MiniLoad <no-reply@miniload.app>').trim();
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject: 'Your MiniLoad password reset code',
        text: `Hi ${userName || 'there'},\n\nUse this 6-digit verification code to reset your MiniLoad password: ${code}\n\nThis code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.`,
      }),
    });

    if (!response.ok) {
      console.warn('Password reset email delivery failed with status:', response.status);
      return { delivered: false, channel: 'resend' };
    }

    return { delivered: true, channel: 'resend' };
  } catch (err) {
    console.warn('Password reset email error:', err.message);
    return { delivered: false, channel: 'resend' };
  }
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

  const passwordIssue = validateNewPassword(password);
  if (passwordIssue) {
    return res.status(400).json({ message: passwordIssue });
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

    const salt = await bcrypt.genSalt(12);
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

// 1B. ADMIN REGISTRATION STATUS (NEVER EXPOSES SECRET OR ALLOWLIST)
export const getAdminRegistrationStatus = (req, res) => {
  const config = getAdminRegistrationConfig();
  return res.status(200).json({
    enabled: config.enabled,
    emailRestricted: config.allowedEmails.length > 0,
  });
};

// 1C. REGISTER ADMIN USER (STRICTLY GATED BY SERVER ENV VARS + CONSTANT-TIME SECRET CHECK)
export const registerAdminUser = async (req, res) => {
  const config = getAdminRegistrationConfig();
  if (!config.enabled) {
    return res.status(503).json({
      message: 'Admin registration is currently disabled on this server.',
    });
  }

  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const lockoutKey = `admin-reg:${clientIp}`;
  const lockedSeconds = getLockoutRemainingSeconds(lockoutKey);
  if (lockedSeconds > 0) {
    const mins = Math.ceil(lockedSeconds / 60);
    res.setHeader('Retry-After', String(lockedSeconds));
    return res.status(429).json({
      message: `Too many invalid admin registration attempts. Please wait ${mins} ${mins === 1 ? 'minute' : 'minutes'} and try again.`,
      retryAfterSeconds: lockedSeconds,
    });
  }

  const { name, email, phone, password, adminSecret } = req.body || {};

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    typeof adminSecret !== 'string' ||
    !name.trim() ||
    !email.trim() ||
    !password ||
    !adminSecret.trim()
  ) {
    return res.status(400).json({
      message: 'Please provide name, email, password, and the admin registration secret.',
    });
  }

  // Verify secret BEFORE checking email allowlist or database to prevent account/allowlist probing
  if (!timingSafeSecretEqual(adminSecret.trim(), config.configuredSecret)) {
    const attemptState = recordFailedAttempt(lockoutKey, ADMIN_LOCKOUT_WINDOW_MS);
    if (attemptState.lockedSeconds > 0) {
      res.setHeader('Retry-After', String(attemptState.lockedSeconds));
      return res.status(429).json({
        message: 'Too many invalid admin registration attempts. Please try again in 15 minutes.',
        retryAfterSeconds: attemptState.lockedSeconds,
      });
    }
    return res.status(403).json({
      message: 'Invalid admin registration credentials.',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: 'Please provide a valid email address.' });
  }

  if (config.allowedEmails.length > 0 && !config.allowedEmails.includes(normalizedEmail)) {
    recordFailedAttempt(lockoutKey, ADMIN_LOCKOUT_WINDOW_MS);
    return res.status(403).json({
      message: 'This email address is not authorized for admin registration.',
    });
  }

  const passwordIssue = validateAdminPassword(password);
  if (passwordIssue) {
    return res.status(400).json({ message: passwordIssue });
  }

  const cleanName = name.trim().slice(0, 100);
  const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 20) : null;

  try {
    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const adminUser = await createAdminUser(
      cleanName,
      normalizedEmail,
      hashedPassword,
      cleanPhone
    );

    await ensureUserReferralCode(adminUser.id).catch(() => null);
    failedLoginTracker.delete(lockoutKey);

    return res.status(201).json({
      message: 'Admin account created successfully. Please sign in with your new credentials.',
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        phone: adminUser.phone || null,
        role: adminUser.role,
        is_verified: Boolean(adminUser.is_verified),
        verification_status: adminUser.verification_status || 'approved',
      },
    });
  } catch (error) {
    console.error('Admin Register Error:', error);
    return res.status(500).json({ message: 'Server error during admin registration.' });
  }
};

// 2. LOGIN USER (EMAIL OR PHONE + REMEMBER ME + LOCKOUT GUARD + HTTPONLY COOKIE)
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
    const user = await findUserByIdentifier(rawIdentifier);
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
    const { token, expiresIn, maxAgeSeconds } = signAccessToken(user, staySignedIn);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, maxAgeSeconds));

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

// 3. RESTORE ACTIVE SESSION FROM HTTPONLY COOKIE OR BEARER TOKEN
export const getCurrentSession = async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) {
      return res.status(401).json({ message: 'Session expired.' });
    }

    const referralInfo = await ensureUserReferralCode(user.id).catch(() => null);
    const { token, expiresIn, maxAgeSeconds } = signAccessToken(user, true);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, maxAgeSeconds));

    return res.status(200).json({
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
    console.error('Session Restore Error:', error);
    return res.status(500).json({ message: 'Unable to restore session.' });
  }
};

// 4. LOGOUT CURRENT DEVICE (CLEAR HTTPONLY COOKIE)
export const logoutUser = async (req, res) => {
  res.setHeader('Set-Cookie', buildClearSessionCookieHeader(req));
  return res.status(200).json({ message: 'Signed out successfully.' });
};

// 5. LOGOUT ALL DEVICES (REVOKE ALL TOKENS VIA TOKEN_VERSION INCREMENT)
export const logoutAllSessions = async (req, res) => {
  try {
    await incrementUserTokenVersion(req.user.id);
    res.setHeader('Set-Cookie', buildClearSessionCookieHeader(req));
    return res.status(200).json({
      message: 'Signed out of all devices successfully.',
    });
  } catch (error) {
    console.error('Logout All Error:', error);
    return res.status(500).json({ message: 'Unable to sign out all devices.' });
  }
};

// 6. CHANGE PASSWORD (AUTHENTICATED — REVOKES OTHER SESSIONS & ISSUES FRESH TOKEN)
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

  const passwordIssue = validateNewPassword(newPassword);
  if (passwordIssue) {
    return res.status(400).json({ message: passwordIssue });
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

    const salt = await bcrypt.genSalt(12);
    const hashed = await bcrypt.hash(newPassword, salt);
    const updated = await updateUserPassword(user.id, hashed);

    const nextUser = {
      ...user,
      token_version: Number(updated?.token_version) || (Number(user.token_version) || 1) + 1,
    };
    const { token, maxAgeSeconds } = signAccessToken(nextUser, true);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, maxAgeSeconds));

    return res.status(200).json({
      message: 'Password updated successfully. Other active sessions have been signed out.',
      token,
    });
  } catch (error) {
    console.error('Change Password Error:', error);
    return res.status(500).json({ message: 'Server error updating password.' });
  }
};

// 7. REQUEST FORGOT PASSWORD RESET CODE (ZERO ACCOUNT ENUMERATION)
export const forgotPassword = async (req, res) => {
  const { identifier } = req.body || {};
  const trimmed = typeof identifier === 'string' ? identifier.trim() : '';

  if (!trimmed || trimmed.length < 5) {
    return res.status(400).json({
      message: 'Please enter your registered email address or mobile number.',
    });
  }

  const genericMessage =
    'If an account matches those details, a 6-digit password reset code has been generated and dispatched. You can also reset immediately with a Personal Backup Recovery Code.';

  try {
    const user = await findUserByIdentifier(trimmed);
    const emailConfigured = Boolean((process.env.RESEND_API_KEY || '').trim());

    if (user) {
      const otpCode = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashResetSecret(user.id, otpCode);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await createPasswordResetToken({
        userId: user.id,
        codeHash,
        expiresAt,
        issuedBy: 'self',
      });

      if (emailConfigured && user.email) {
        await sendPasswordResetEmail({
          toEmail: user.email,
          userName: user.name,
          code: otpCode,
        });
      }
    } else {
      // Keep timing comparable when user does not exist
      crypto.createHmac('sha256', process.env.JWT_SECRET).update(trimmed).digest('hex');
    }

    return res.status(200).json({
      message: genericMessage,
      emailDeliveryConfigured: emailConfigured,
      expiresInMinutes: 10,
    });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    return res.status(500).json({
      message: 'Unable to process password reset request right now.',
    });
  }
};

// 8. COMPLETE PASSWORD RESET (VIA 6-DIGIT OTP OR ONE-TIME RECOVERY CODE)
export const resetPassword = async (req, res) => {
  const {
    identifier,
    resetMethod = 'otp',
    code,
    newPassword,
  } = req.body || {};

  const trimmedIdentifier = typeof identifier === 'string' ? identifier.trim() : '';
  const trimmedCode = typeof code === 'string' ? code.trim() : '';

  if (!trimmedIdentifier || !trimmedCode || typeof newPassword !== 'string') {
    return res.status(400).json({
      message: 'Account email/phone, verification code, and new password are all required.',
    });
  }

  const passwordIssue = validateNewPassword(newPassword);
  if (passwordIssue) {
    return res.status(400).json({ message: passwordIssue });
  }

  const method = resetMethod === 'recovery_code' ? 'recovery_code' : 'otp';
  const lockoutKey = `reset:${trimmedIdentifier.toLowerCase()}`;
  const lockedSeconds = getLockoutRemainingSeconds(lockoutKey);
  if (lockedSeconds > 0) {
    const mins = Math.ceil(lockedSeconds / 60);
    res.setHeader('Retry-After', String(lockedSeconds));
    return res.status(429).json({
      message: `Too many invalid reset attempts. Please wait ${mins} ${mins === 1 ? 'minute' : 'minutes'} and try again.`,
      retryAfterSeconds: lockedSeconds,
    });
  }

  try {
    const user = await findUserByIdentifier(trimmedIdentifier);
    if (!user) {
      recordFailedAttempt(lockoutKey);
      return res.status(400).json({
        message: 'Invalid or expired reset code. Please check your details and try again.',
      });
    }

    if (method === 'recovery_code') {
      const normalizedRecovery = normalizeRecoveryCodeInput(trimmedCode);
      if (normalizedRecovery.length !== 8) {
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Invalid recovery code format. Expected format like ML-ABCD-1234.',
        });
      }

      const candidateHash = hashResetSecret(user.id, `recovery:${normalizedRecovery}`);
      const unusedCodes = await listUnusedRecoveryCodes(user.id);
      const matched = unusedCodes.find((row) =>
        timingSafeHashEqual(row.code_hash, candidateHash)
      );

      if (!matched) {
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Invalid or already used recovery code.',
        });
      }

      await markRecoveryCodeUsed(matched.id);
    } else {
      const normalizedOtp = trimmedCode.replace(/\D/g, '');
      if (!/^\d{6}$/.test(normalizedOtp)) {
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Please enter the valid 6-digit verification code.',
        });
      }

      const activeToken = await findLatestActiveResetToken(user.id);
      if (!activeToken) {
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Invalid or expired reset code. Please request a new code.',
        });
      }

      const isExpired = new Date(activeToken.expires_at).getTime() <= Date.now();
      const tooManyAttempts = Number(activeToken.attempts) >= MAX_RESET_OTP_ATTEMPTS;
      if (isExpired || tooManyAttempts) {
        await markResetTokenUsed(activeToken.id);
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Reset code has expired or exceeded attempts. Please request a new code.',
        });
      }

      const candidateHash = hashResetSecret(user.id, normalizedOtp);
      if (!timingSafeHashEqual(activeToken.code_hash, candidateHash)) {
        const updatedAttempts = await incrementResetTokenAttempts(activeToken.id);
        if (Number(updatedAttempts?.attempts) >= MAX_RESET_OTP_ATTEMPTS) {
          await markResetTokenUsed(activeToken.id);
        }
        recordFailedAttempt(lockoutKey);
        return res.status(400).json({
          message: 'Invalid reset code. Please check the 6-digit code and try again.',
        });
      }

      await markResetTokenUsed(activeToken.id);
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    await updateUserPassword(user.id, hashedPassword);

    // Clear any failed login or reset lockouts for this account
    failedLoginTracker.delete(lockoutKey);
    if (user.email) {
      failedLoginTracker.delete(`email:${user.email.toLowerCase()}`);
    }
    if (user.phone) {
      failedLoginTracker.delete(`phone:${String(user.phone).replace(/\D/g, '').slice(-10)}`);
    }

    res.setHeader('Set-Cookie', buildClearSessionCookieHeader(req));

    return res.status(200).json({
      message: 'Password reset successfully. All previous sessions have been signed out — you can now sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset Password Error:', error);
    return res.status(500).json({
      message: 'Server error resetting password.',
    });
  }
};

// 9. GET RECOVERY CODES STATUS (AUTHENTICATED — NEVER EXPOSES PLAINTEXT)
export const getRecoveryCodesSummary = async (req, res) => {
  try {
    const stats = await getRecoveryCodeStats(req.user.id);
    return res.status(200).json(stats);
  } catch (error) {
    console.error('Get Recovery Codes Summary Error:', error);
    return res.status(500).json({ message: 'Unable to load recovery code status.' });
  }
};

// 10. GENERATE / REGENERATE ONE-TIME RECOVERY CODES (REQUIRES CURRENT PASSWORD)
export const regenerateRecoveryCodes = async (req, res) => {
  const { currentPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({
      message: 'Please enter your current password to generate backup recovery codes.',
    });
  }

  try {
    const user = await findUserWithPasswordById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    const validPassword = await bcrypt.compare(currentPassword, user.password);
    if (!validPassword) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    const plaintextCodes = [];
    const codeHashes = [];
    for (let i = 0; i < RECOVERY_CODE_COUNT; i += 1) {
      const code = generateRecoveryCode();
      const normalized = normalizeRecoveryCodeInput(code);
      plaintextCodes.push(code);
      codeHashes.push(hashResetSecret(user.id, `recovery:${normalized}`));
    }

    await replaceRecoveryCodes(user.id, codeHashes);

    return res.status(200).json({
      message: 'Backup recovery codes generated. Save them somewhere safe — they will only be shown once.',
      codes: plaintextCodes,
      totalCount: plaintextCodes.length,
      remainingCount: plaintextCodes.length,
    });
  } catch (error) {
    console.error('Regenerate Recovery Codes Error:', error);
    return res.status(500).json({ message: 'Unable to generate recovery codes.' });
  }
};