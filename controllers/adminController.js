import crypto from 'crypto';
import { User } from '../models/User.js';
import { Provider } from '../models/Provider.js';
import { Booking } from '../models/Booking.js';
import { ServiceCategory } from '../models/ServiceCategory.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { AdminInvite } from '../models/AdminInvite.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString, escapeCsvCell, isValidObjectId } from '../utils/sanitize.js';
import { createAndDispatchNotification } from '../utils/notificationService.js';
import { sendVerificationEmail } from '../utils/mailer.js';

export const getAdminOverview = asyncHandler(async (req, res) => {
  const area = cleanString(req.query.area || '', 80);
  const categoryId = cleanString(req.query.categoryId || '', 40);
  const status = cleanString(req.query.status || '', 30);

  const bookingMatch = {};
  if (area && area !== 'All') bookingMatch.area = area;
  if (categoryId && categoryId !== 'All' && isValidObjectId(categoryId)) {
    const mongoose = (await import('mongoose')).default;
    bookingMatch.categoryId = new mongoose.Types.ObjectId(categoryId);
  }
  if (status && status !== 'All') bookingMatch.status = status;

  const [
    totalCustomers,
    totalProviders,
    pendingVerifications,
    verifiedProviders,
    rejectedProviders,
    totalBookings,
    bookingsByStatus,
    bookingsByArea,
    bookingsByCategory,
    revenueSummary,
    recentBookings,
  ] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    Provider.countDocuments(),
    Provider.countDocuments({ verificationStatus: 'pending' }),
    Provider.countDocuments({ verificationStatus: 'verified' }),
    Provider.countDocuments({ verificationStatus: 'rejected' }),
    Booking.countDocuments(bookingMatch),
    Booking.aggregate([
      { $match: bookingMatch },
      { $group: { _id: '$status', count: { $sum: 1 }, volume: { $sum: '$amount' } } },
    ]),
    Booking.aggregate([
      { $match: bookingMatch },
      { $group: { _id: '$area', count: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      { $sort: { count: -1 } },
    ]),
    Booking.aggregate([
      { $match: bookingMatch },
      {
        $lookup: {
          from: 'servicecategories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'cat',
        },
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$categoryId',
          categoryName: { $first: '$cat.name' },
          count: { $sum: 1 },
          revenue: { $sum: '$amount' },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Booking.aggregate([
      { $match: { ...bookingMatch, paymentStatus: 'Paid' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amount' },
          paidCount: { $sum: 1 },
        },
      },
    ]),
    Booking.find(bookingMatch)
      .populate('customerId', 'name area')
      .populate('providerId', 'businessName verificationStatus')
      .populate('categoryId', 'name')
      .populate('serviceId', 'title')
      .sort({ createdAt: -1 })
      .limit(12),
  ]);

  const paidStats = revenueSummary[0] || { totalRevenue: 0, paidCount: 0 };

  return sendResponse(res, 200, 'Admin overview retrieved.', {
    stats: {
      totalCustomers,
      totalProviders,
      pendingVerifications,
      verifiedProviders,
      rejectedProviders,
      totalBookings,
      simulatedRevenue: paidStats.totalRevenue,
      paidBookingsCount: paidStats.paidCount,
    },
    bookingsByStatus,
    bookingsByArea,
    bookingsByCategory,
    recentBookings,
  });
});

export const getAdminCustomers = asyncHandler(async (req, res) => {
  const search = cleanString(req.query.search || '', 80);
  const area = cleanString(req.query.area || '', 80);

  const filter = { role: 'customer' };
  if (area && area !== 'All') filter.area = area;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const customers = await User.find(filter).select('-passwordHash').sort({ createdAt: -1 });
  return sendResponse(res, 200, 'Customers retrieved.', { customers });
});

export const toggleUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid user ID.');
  }
  if (id === req.user._id.toString()) {
    throw new ApiError(400, 'You cannot deactivate your own admin account.');
  }

  const user = await User.findById(id).select('-passwordHash');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  user.isActive = !user.isActive;
  await user.save();

  return sendResponse(res, 200, `User ${user.isActive ? 'activated' : 'deactivated'}.`, { user });
});

export const getAdminProviders = asyncHandler(async (req, res) => {
  const verificationStatus = cleanString(req.query.verificationStatus || '', 20);
  const search = cleanString(req.query.search || '', 80);

  const filter = {};
  if (verificationStatus && verificationStatus !== 'All') {
    filter.verificationStatus = verificationStatus;
  }
  if (search) {
    filter.$or = [
      { businessName: { $regex: search, $options: 'i' } },
      { city: { $regex: search, $options: 'i' } },
    ];
  }

  const providers = await Provider.find(filter)
    .populate('userId', 'name email phone area isActive')
    .populate('categories', 'name icon')
    .sort({ createdAt: -1 });

  return sendResponse(res, 200, 'Providers retrieved for admin.', { providers });
});

export const verifyProviderApplication = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid provider ID.');
  }

  const decision = cleanString(req.body.verificationStatus, 20);
  const notes = cleanString(req.body.verificationNotes || '', 400);

  if (!['verified', 'rejected', 'pending'].includes(decision)) {
    throw new ApiError(400, 'Decision must be "verified", "rejected", or "pending".');
  }

  const provider = await Provider.findById(id).populate('userId', 'name email');
  if (!provider) {
    throw new ApiError(404, 'Provider application not found.');
  }

  provider.verificationStatus = decision;
  provider.verificationNotes = notes || (decision === 'verified' ? 'Approved by Admin.' : 'Rejected by Admin.');
  provider.verifiedAt = decision === 'verified' ? new Date() : null;
  provider.verifiedBy = req.user._id;
  if (decision === 'verified') {
    provider.isAvailable = true;
  }
  await provider.save();

  await createAndDispatchNotification({
    userId: provider.userId._id,
    title: `Provider Application ${decision.toUpperCase()}`,
    message:
      decision === 'verified'
        ? `Congratulations! ${provider.businessName} is now Verified and live on Sahulat.`
        : `Your application status was updated to ${decision}. ${provider.verificationNotes}`,
    type: 'verification',
  });

  sendVerificationEmail({
    to: provider.userId.email,
    name: provider.userId.name,
    businessName: provider.businessName,
    verificationStatus: decision,
    notes: provider.verificationNotes,
  });

  return sendResponse(res, 200, `Provider marked as ${decision}.`, { provider });
});

export const createCategory = asyncHandler(async (req, res) => {
  const name = cleanString(req.body.name, 80);
  const description = cleanString(req.body.description || '', 400);
  const icon = cleanString(req.body.icon || 'Wrench', 40);
  const group = cleanString(req.body.group || 'Home Services', 40);
  const basePriceMin = Number(req.body.basePriceMin || 800);
  const basePriceMax = Number(req.body.basePriceMax || 5000);

  if (!name || name.length < 2) {
    throw new ApiError(400, 'Category name must be at least 2 characters.');
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const category = await ServiceCategory.create({
    name,
    slug,
    description,
    icon,
    group,
    basePriceMin,
    basePriceMax,
  });

  return sendResponse(res, 201, 'Service category created.', { category });
});

export const getAdminBookings = asyncHandler(async (req, res) => {
  const status = cleanString(req.query.status || '', 30);
  const area = cleanString(req.query.area || '', 80);
  const categoryId = cleanString(req.query.categoryId || '', 40);
  const search = cleanString(req.query.search || '', 80);

  const filter = {};
  if (status && status !== 'All') filter.status = status;
  if (area && area !== 'All') filter.area = area;
  if (categoryId && categoryId !== 'All' && isValidObjectId(categoryId)) filter.categoryId = categoryId;
  if (search) {
    filter.$or = [
      { trackingNumber: { $regex: search, $options: 'i' } },
      { area: { $regex: search, $options: 'i' } },
    ];
  }

  const bookings = await Booking.find(filter)
    .populate('customerId', 'name email phone area')
    .populate('providerId', 'businessName verificationStatus')
    .populate('serviceId', 'title price')
    .populate('categoryId', 'name')
    .sort({ createdAt: -1 });

  return sendResponse(res, 200, 'Admin bookings retrieved.', { bookings });
});

export const createAdminInvite = asyncHandler(async (req, res) => {
  const label = cleanString(req.body.label || 'Admin Onboarding Invite', 100);
  const rawCode = `SH-ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');

  const invite = await AdminInvite.create({
    codeHash,
    label,
    createdBy: req.user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return sendResponse(res, 201, 'Single-use Admin invite code generated.', {
    inviteCode: rawCode,
    expiresAt: invite.expiresAt,
    label: invite.label,
  });
});

export const exportBookingsCsv = asyncHandler(async (req, res) => {
  const bookings = await Booking.find()
    .populate('customerId', 'name email')
    .populate('providerId', 'businessName')
    .populate('serviceId', 'title')
    .populate('categoryId', 'name')
    .sort({ createdAt: -1 });

  const header = [
    'Tracking Number',
    'Customer',
    'Provider',
    'Category',
    'Service',
    'Area',
    'Scheduled Date',
    'Scheduled Time',
    'Status',
    'Payment Status',
    'Amount (PKR)',
  ]
    .map(escapeCsvCell)
    .join(',');

  const rows = bookings.map((b) =>
    [
      b.trackingNumber,
      b.customerId?.name || '',
      b.providerId?.businessName || '',
      b.categoryId?.name || '',
      b.serviceId?.title || '',
      b.area,
      b.scheduledDate,
      b.scheduledTime,
      b.status,
      b.paymentStatus,
      b.amount,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [header, ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sahulat-bookings-report.csv"');
  res.status(200).send(csv);
});
