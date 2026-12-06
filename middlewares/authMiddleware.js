import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Provider } from '../models/Provider.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const protect = asyncHandler(async (req, res, next) => {
  let token = '';
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.sahulat_token) {
    token = req.cookies.sahulat_token;
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    throw new ApiError(401, 'Session expired or invalid token. Please sign in again.');
  }

  const user = await User.findById(decoded.userId).select('-passwordHash');
  if (!user) {
    throw new ApiError(401, 'Account associated with this token no longer exists.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been suspended. Contact Sahulat support.');
  }

  req.user = user;
  req.authToken = token;
  next();
});

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Forbidden: insufficient permissions for this action.'));
    }
    next();
  };
};

export const requireVerifiedProvider = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'provider') {
    throw new ApiError(403, 'Provider role required.');
  }
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) {
    throw new ApiError(404, 'Provider profile not found. Complete onboarding first.');
  }
  if (provider.verificationStatus !== 'verified') {
    throw new ApiError(
      403,
      `Your provider account is currently "${provider.verificationStatus}". Only verified providers can manage eligible bookings.`
    );
  }
  req.provider = provider;
  next();
});
