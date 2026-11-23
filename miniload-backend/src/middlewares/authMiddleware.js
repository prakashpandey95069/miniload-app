import jwt from 'jsonwebtoken';
import { findUserById } from '../models/userModel.js';

export const authenticateUser = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Access denied. No token provided.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    req.user = decoded;

    next();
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