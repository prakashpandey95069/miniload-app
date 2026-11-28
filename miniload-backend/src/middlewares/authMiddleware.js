import jwt from 'jsonwebtoken';
import { findUserById } from '../models/userModel.js';

export const SESSION_COOKIE_NAME = 'miniload_session';

export const parseCookies = (cookieHeader = '') => {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  });
  return cookies;
};

const isMutationMethod = (method = '') =>
  ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method).toUpperCase());

const isTrustedCookieOrigin = (req) => {
  if (req.headers['x-requested-with']) {
    return true;
  }

  const origin = req.headers.origin;
  if (!origin) {
    return false;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    const parsedOrigin = new URL(origin);
    if (host && parsedOrigin.host === host) {
      return true;
    }
    if (process.env.CLIENT_URL && origin === process.env.CLIENT_URL) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
};

export const authenticateUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  let token = null;
  let usedCookieAuth = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      usedCookieAuth = true;
    }
  }

  if (!token) {
    return res.status(401).json({
      message: 'Access denied. No token provided.',
    });
  }

  if (usedCookieAuth && isMutationMethod(req.method) && !isTrustedCookieOrigin(req)) {
    return res.status(403).json({
      message: 'Cross-site request blocked for security.',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await findUserById(decoded.id);

    if (!dbUser) {
      return res.status(401).json({
        message: 'Account session is no longer valid.',
      });
    }

    const currentVersion = Number(dbUser.token_version) || 1;
    const tokenVersion = Number(decoded.tv) || 1;
    if (tokenVersion !== currentVersion) {
      return res.status(401).json({
        message: 'Session has been signed out. Please sign in again.',
      });
    }

    req.user = {
      id: dbUser.id,
      role: dbUser.role,
      tv: currentVersion,
    };

    return next();
  } catch (error) {
    console.error('JWT Error:', error.message);

    return res.status(403).json({
      message: 'Invalid or expired token.',
    });
  }
};

export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (
      !req.user ||
      !allowedRoles.includes(req.user.role)
    ) {
      return res.status(403).json({
        message: `Forbidden: Access restricted to [${allowedRoles.join(
          ', '
        )}] roles only.`,
      });
    }

    next();
  };
};

export const requireVerifiedDriver = async (
  req,
  res,
  next
) => {
  try {
    const user = await findUserById(req.user.id);

    if (!user || !user.is_verified) {
      return res.status(403).json({
        message:
          'Your driver account is pending admin verification.',
      });
    }

    next();
  } catch (error) {
    console.error(
      'Verification Check Error:',
      error
    );

    return res.status(500).json({
      message:
        'Server error checking verification status',
    });
  }
};