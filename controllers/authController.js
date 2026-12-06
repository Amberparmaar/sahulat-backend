import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Provider } from '../models/Provider.js';
import { Wallet } from '../models/Wallet.js';
import { AdminInvite } from '../models/AdminInvite.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString } from '../utils/sanitize.js';
import { uploadBufferToCloudinary, deleteCloudinaryAsset } from '../utils/cloudinary.js';
import { sendTransactionalEmail } from '../utils/mailer.js';

const signToken = (user) => {
  return jwt.sign(
    { userId: user._id.toString(), role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
};

const setAuthCookie = (res, token) => {
  const isProd = env.nodeEnv === 'production';
  res.cookie('sahulat_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    ...(isProd ? {} : {}),
  });
};

const safeEquals = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const hashInviteCode = (code) => {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
};

export const register = asyncHandler(async (req, res) => {
  const name = cleanString(req.body.name, 100);
  const email = cleanString(req.body.email, 150).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const phone = cleanString(req.body.phone || '', 30);
  const role = cleanString(req.body.role || 'customer', 20).toLowerCase();
  const area = cleanString(req.body.area || 'DHA Phase 5', 100);
  const city = cleanString(req.body.city || 'Karachi', 60);
  const address = cleanString(req.body.address || '', 300);
  const inviteCode = cleanString(req.body.inviteCode || '', 120);
  const businessName = cleanString(req.body.businessName || '', 120);

  if (!name || name.length < 2) {
    throw new ApiError(400, 'Full name must be at least 2 characters.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (password.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters.');
  }
  if (!['customer', 'provider', 'admin'].includes(role)) {
    throw new ApiError(400, 'Invalid account role selected.');
  }

  let matchedInvite = null;
  if (role === 'admin') {
    if (!inviteCode) {
      throw new ApiError(403, 'Admin registration requires a valid invite code.');
    }
    const matchesEnvCode = Boolean(env.adminInviteCode && safeEquals(inviteCode, env.adminInviteCode));
    if (!matchesEnvCode) {
      const codeHash = hashInviteCode(inviteCode);
      matchedInvite = await AdminInvite.findOne({
        codeHash,
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
      if (!matchedInvite) {
        throw new ApiError(403, 'Invalid or expired Admin invite code.');
      }
    }
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.create({
    name,
    email,
    passwordHash,
    phone,
    role,
    area,
    city,
    address,
  });

  await Wallet.create({
    userId: user._id,
    balance: role === 'customer' ? 5000 : 0, // Welcome simulated wallet credit for new customers
    currency: 'PKR',
  });

  let provider = null;
  if (role === 'provider') {
    provider = await Provider.create({
      userId: user._id,
      businessName: businessName || `${name} Services`,
      areas: [area],
      city,
      verificationStatus: 'pending',
    });
  }

  if (matchedInvite) {
    matchedInvite.usedBy = user._id;
    matchedInvite.usedAt = new Date();
    await matchedInvite.save();
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  sendTransactionalEmail({
    to: user.email,
    subject: 'Welcome to Sahulat — Your Account is Ready',
    html: `<p>Assalam-o-Alaikum ${user.name}, welcome to Sahulat (${role} account).</p>`,
  });

  const userObj = user.toObject();
  delete userObj.passwordHash;

  return sendResponse(res, 201, 'Registration successful.', {
    token,
    user: userObj,
    provider,
  });
});

export const login = asyncHandler(async (req, res) => {
  const email = cleanString(req.body.email, 150).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account is suspended. Contact Sahulat support.');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  const [wallet, provider] = await Promise.all([
    Wallet.findOne({ userId: user._id }),
    user.role === 'provider' ? Provider.findOne({ userId: user._id }).populate('categories') : null,
  ]);

  const userObj = user.toObject();
  delete userObj.passwordHash;

  return sendResponse(res, 200, 'Signed in successfully.', {
    token,
    user: userObj,
    walletBalance: wallet?.balance ?? 0,
    provider,
  });
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('sahulat_token', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
  });
  return sendResponse(res, 200, 'Signed out successfully.');
});

export const getMe = asyncHandler(async (req, res) => {
  const [wallet, provider] = await Promise.all([
    Wallet.findOne({ userId: req.user._id }),
    req.user.role === 'provider'
      ? Provider.findOne({ userId: req.user._id }).populate('categories')
      : null,
  ]);

  return sendResponse(res, 200, 'Authenticated session loaded.', {
    token: req.authToken,
    user: req.user,
    walletBalance: wallet?.balance ?? 0,
    provider,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  if (typeof req.body.name === 'string' && req.body.name.trim().length >= 2) {
    updates.name = cleanString(req.body.name, 100);
  }
  if (typeof req.body.phone === 'string') {
    updates.phone = cleanString(req.body.phone, 30);
  }
  if (typeof req.body.area === 'string' && req.body.area.trim()) {
    updates.area = cleanString(req.body.area, 100);
  }
  if (typeof req.body.city === 'string' && req.body.city.trim()) {
    updates.city = cleanString(req.body.city, 60);
  }
  if (typeof req.body.address === 'string') {
    updates.address = cleanString(req.body.address, 300);
  }
  if (req.body.preferredLanguage === 'en' || req.body.preferredLanguage === 'ur') {
    updates.preferredLanguage = req.body.preferredLanguage;
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  }).select('-passwordHash');

  return sendResponse(res, 200, 'Profile updated successfully.', { user });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select an image file to upload.');
  }

  const previousPublicId = req.user.avatarPublicId;
  const uploaded = await uploadBufferToCloudinary(req.file, 'sahulat/avatars');

  const user = await User.findByIdAndUpdate(
    req.user._id,
    {
      avatarUrl: uploaded.url,
      avatarPublicId: uploaded.publicId,
    },
    { new: true }
  ).select('-passwordHash');

  if (previousPublicId) {
    deleteCloudinaryAsset(previousPublicId);
  }

  return sendResponse(res, 200, 'Avatar uploaded successfully.', {
    user,
    storageMode: uploaded.storageMode,
  });
});
