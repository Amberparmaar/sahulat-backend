import QRCode from 'qrcode';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Provider } from '../models/Provider.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Review } from '../models/Review.js';
import { Availability } from '../models/Availability.js';
import { getNextSequence } from '../models/Counter.js';
import { env } from '../config/env.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString, isValidObjectId } from '../utils/sanitize.js';
import { createAndDispatchNotification, notifyAdmins } from '../utils/notificationService.js';
import { sendBookingEmail } from '../utils/mailer.js';

const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Completed: [],
  Cancelled: [],
};

const ACTIVE_BOOKING_STATUSES = ['Requested', 'Accepted', 'On the way', 'In Progress'];

export const createBooking = asyncHandler(async (req, res) => {
  const serviceId = cleanString(req.body.serviceId, 40);
  const scheduledDate = cleanString(req.body.scheduledDate, 20);
  const scheduledTime = cleanString(req.body.scheduledTime, 10);
  const area = cleanString(req.body.area || req.user.area, 100);
  const address = cleanString(req.body.address || req.user.address, 350);
  const notes = cleanString(req.body.notes || '', 500);

  if (!isValidObjectId(serviceId)) {
    throw new ApiError(400, 'Please select a valid service.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
    throw new ApiError(400, 'Scheduled date must be formatted as YYYY-MM-DD.');
  }
  if (!/^\d{2}:\d{2}$/.test(scheduledTime)) {
    throw new ApiError(400, 'Scheduled time must be formatted as HH:mm.');
  }
  if (!area || !address) {
    throw new ApiError(400, 'Service area and street address are required.');
  }

  const service = await Service.findById(serviceId).populate('categoryId');
  if (!service || !service.isActive) {
    throw new ApiError(404, 'Selected service is unavailable.');
  }

  const provider = await Provider.findById(service.providerId).populate('userId', 'name email');
  if (!provider || provider.verificationStatus !== 'verified') {
    throw new ApiError(400, 'Only verified providers can receive bookings.');
  }
  if (!provider.isAvailable) {
    throw new ApiError(400, 'This provider is currently paused and not accepting new requests.');
  }

  // Slot conflict prevention (stretch goal + safety)
  const conflictingBooking = await Booking.findOne({
    providerId: provider._id,
    scheduledDate,
    scheduledTime,
    status: { $in: ACTIVE_BOOKING_STATUSES },
  });
  if (conflictingBooking) {
    throw new ApiError(
      409,
      `Time slot ${scheduledTime} on ${scheduledDate} is already booked for this provider. Please choose another slot.`
    );
  }

  // Check if provider explicitly blocked this slot in Availability calendar
  const dayAvail = await Availability.findOne({ providerId: provider._id, date: scheduledDate });
  if (dayAvail) {
    const blocked = dayAvail.timeSlots.find(
      (s) => s.startTime === scheduledTime && (s.isBlocked || s.bookingId)
    );
    if (blocked) {
      throw new ApiError(409, 'Selected time slot is unavailable in provider schedule.');
    }
  }

  const seq = await getNextSequence('booking_2026');
  const trackingNumber = `SH-2026-${String(seq).padStart(4, '0')}`;

  // Never trust price from client — compute on backend from Service record
  const serverAmount = service.price;

  const booking = await Booking.create({
    trackingNumber,
    customerId: req.user._id,
    providerId: provider._id,
    serviceId: service._id,
    categoryId: service.categoryId._id,
    status: 'Requested',
    scheduledDate,
    scheduledTime,
    area,
    city: provider.city || req.user.city || 'Karachi',
    address,
    notes,
    amount: serverAmount,
    paymentStatus: 'Unpaid',
  });

  await BookingStatusHistory.create({
    bookingId: booking._id,
    status: 'Requested',
    changedBy: req.user._id,
    changedByRole: 'customer',
    note: 'Booking created by customer',
  });

  if (dayAvail) {
    const slot = dayAvail.timeSlots.find((s) => s.startTime === scheduledTime);
    if (slot) {
      slot.bookingId = booking._id;
      slot.isBlocked = true;
      await dayAvail.save();
    }
  }

  await createAndDispatchNotification({
    userId: provider.userId._id,
    title: 'New Booking Request',
    message: `${req.user.name} booked "${service.title}" in ${area} (${trackingNumber}).`,
    type: 'booking',
    relatedBookingId: booking._id,
    trackingNumber,
    extraSocketEvent: 'booking:updated',
    extraSocketPayload: { bookingId: booking._id.toString(), status: 'Requested', trackingNumber },
  });

  await notifyAdmins({
    title: 'New Marketplace Booking',
    message: `${trackingNumber} created for ${service.title} (${area}).`,
    type: 'booking',
    relatedBookingId: booking._id,
    trackingNumber,
  });

  sendBookingEmail({
    to: req.user.email,
    name: req.user.name,
    trackingNumber,
    serviceTitle: service.title,
    status: 'Requested',
    amount: serverAmount,
  });

  const populated = await Booking.findById(booking._id)
    .populate('serviceId', 'title price durationMinutes')
    .populate('categoryId', 'name icon')
    .populate({
      path: 'providerId',
      select: 'businessName verificationStatus ratingAverage userId',
      populate: { path: 'userId', select: 'name phone' },
    });

  return sendResponse(res, 201, 'Booking created successfully.', { booking: populated });
});

export const getMyBookings = asyncHandler(async (req, res) => {
  const status = cleanString(req.query.status || '', 30);
  const search = cleanString(req.query.search || '', 80);

  const filter = {};
  if (req.user.role === 'customer') {
    filter.customerId = req.user._id;
  } else if (req.user.role === 'provider') {
    const provider = await Provider.findOne({ userId: req.user._id });
    if (!provider) {
      return sendResponse(res, 200, 'No provider profile found.', { bookings: [] });
    }
    filter.providerId = provider._id;
  }

  if (status && status !== 'All') {
    filter.status = status;
  }
  if (search) {
    filter.$or = [
      { trackingNumber: { $regex: search, $options: 'i' } },
      { area: { $regex: search, $options: 'i' } },
    ];
  }

  const bookings = await Booking.find(filter)
    .populate('customerId', 'name email phone area')
    .populate('serviceId', 'title price durationMinutes')
    .populate('categoryId', 'name icon')
    .populate({
      path: 'providerId',
      select: 'businessName verificationStatus ratingAverage userId',
      populate: { path: 'userId', select: 'name phone' },
    })
    .sort({ createdAt: -1 });

  return sendResponse(res, 200, 'Bookings retrieved.', { bookings });
});

export const getBookingById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid booking ID.');
  }

  const booking = await Booking.findById(id)
    .populate('customerId', 'name email phone area address')
    .populate('serviceId', 'title description price durationMinutes')
    .populate('categoryId', 'name icon')
    .populate({
      path: 'providerId',
      select: 'businessName verificationStatus ratingAverage ratingCount userId',
      populate: { path: 'userId', select: 'name phone email' },
    });

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  const isCustomerOwner = booking.customerId._id.toString() === req.user._id.toString();
  const isProviderOwner = booking.providerId?.userId?._id?.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isCustomerOwner && !isProviderOwner && !isAdmin) {
    throw new ApiError(403, 'Forbidden: you do not have permission to view this booking.');
  }

  const statusHistory = await BookingStatusHistory.find({ bookingId: booking._id })
    .populate('changedBy', 'name role')
    .sort({ timestamp: 1 });

  const review = await Review.findOne({ bookingId: booking._id });

  return sendResponse(res, 200, 'Booking details retrieved.', {
    booking,
    statusHistory,
    review,
  });
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid booking ID.');
  }

  const nextStatus = cleanString(req.body.status, 30);
  const note = cleanString(req.body.note || '', 300);

  const booking = await Booking.findById(id)
    .populate('customerId', 'name email')
    .populate('serviceId', 'title')
    .populate({
      path: 'providerId',
      populate: { path: 'userId', select: 'name email' },
    });

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  const isCustomer = booking.customerId._id.toString() === req.user._id.toString();
  const isProvider = booking.providerId.userId._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isCustomer && !isProvider && !isAdmin) {
    throw new ApiError(403, 'Forbidden: you cannot modify this booking.');
  }

  // Role-specific authorization for transitions
  if (req.user.role === 'customer') {
    if (nextStatus !== 'Cancelled') {
      throw new ApiError(403, 'Customers can only cancel eligible bookings.');
    }
    if (!['Requested', 'Accepted'].includes(booking.status)) {
      throw new ApiError(400, 'Bookings can only be cancelled before work starts.');
    }
  } else if (req.user.role === 'provider') {
    if (booking.providerId.verificationStatus !== 'verified') {
      throw new ApiError(403, 'Only verified providers can update booking statuses.');
    }
    if (!['Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].includes(nextStatus)) {
      throw new ApiError(400, 'Invalid status requested.');
    }
  }

  const allowedNext = ALLOWED_TRANSITIONS[booking.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Cannot transition booking from "${booking.status}" to "${nextStatus}".`
    );
  }

  // If accepting, check slot conflicts
  if (nextStatus === 'Accepted') {
    const conflict = await Booking.findOne({
      _id: { $ne: booking._id },
      providerId: booking.providerId._id,
      scheduledDate: booking.scheduledDate,
      scheduledTime: booking.scheduledTime,
      status: { $in: ['Accepted', 'On the way', 'In Progress'] },
    });
    if (conflict) {
      throw new ApiError(409, 'Slot conflict: another accepted job occupies this date and time.');
    }
  }

  booking.status = nextStatus;
  if (nextStatus === 'Cancelled') {
    booking.cancellationReason = note || `Cancelled by ${req.user.role}`;
    booking.cancelledBy = req.user._id;

    // Release availability slot if any
    await Availability.updateOne(
      { providerId: booking.providerId._id, date: booking.scheduledDate, 'timeSlots.bookingId': booking._id },
      { $set: { 'timeSlots.$.isBlocked': false, 'timeSlots.$.bookingId': null } }
    );

    // Refund simulated wallet if already paid
    if (booking.paymentStatus === 'Paid') {
      const wallet = await Wallet.findOneAndUpdate(
        { userId: booking.customerId._id },
        { $inc: { balance: booking.amount } },
        { new: true }
      );
      if (wallet) {
        const rSeq = await getNextSequence('receipt_2026');
        await WalletTransaction.create({
          walletId: wallet._id,
          userId: booking.customerId._id,
          bookingId: booking._id,
          type: 'refund',
          amount: booking.amount,
          balanceAfter: wallet.balance,
          receiptNumber: `RCP-2026-${String(rSeq).padStart(4, '0')}`,
          description: `Automatic refund for cancelled booking ${booking.trackingNumber}`,
          status: 'completed',
        });
        booking.paymentStatus = 'Refunded';
      }
    }
  }

  if (nextStatus === 'Completed') {
    await Provider.findByIdAndUpdate(booking.providerId._id, {
      $inc: { totalCompletedJobs: 1, earningsTotal: booking.amount },
    });
    await Wallet.findOneAndUpdate(
      { userId: booking.providerId.userId._id },
      { $inc: { balance: booking.amount } },
      { upsert: true }
    );
  }

  await booking.save();

  const historyEntry = await BookingStatusHistory.create({
    bookingId: booking._id,
    status: nextStatus,
    changedBy: req.user._id,
    changedByRole: req.user.role,
    note: note || `Status updated to ${nextStatus}`,
  });

  // Notify the counterparty
  const notifyTargetUserId =
    req.user._id.toString() === booking.customerId._id.toString()
      ? booking.providerId.userId._id
      : booking.customerId._id;

  await createAndDispatchNotification({
    userId: notifyTargetUserId,
    title: `Booking ${nextStatus}`,
    message: `${booking.trackingNumber} (${booking.serviceId.title}) is now ${nextStatus}.`,
    type: 'booking',
    relatedBookingId: booking._id,
    trackingNumber: booking.trackingNumber,
    extraSocketEvent: 'booking:updated',
    extraSocketPayload: {
      bookingId: booking._id.toString(),
      status: nextStatus,
      trackingNumber: booking.trackingNumber,
    },
  });

  sendBookingEmail({
    to: booking.customerId.email,
    name: booking.customerId.name,
    trackingNumber: booking.trackingNumber,
    serviceTitle: booking.serviceId.title,
    status: nextStatus,
    amount: booking.amount,
  });

  return sendResponse(res, 200, `Booking updated to ${nextStatus}.`, {
    booking,
    historyEntry,
  });
});

export const getBookingReceipt = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid booking ID.');
  }

  const booking = await Booking.findById(id)
    .populate('customerId', 'name email phone area')
    .populate('serviceId', 'title price durationMinutes')
    .populate('categoryId', 'name')
    .populate('providerId', 'businessName verificationStatus city');

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  const isOwner = booking.customerId._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  const providerDoc = await Provider.findById(booking.providerId._id);
  const isProvider = providerDoc?.userId?.toString() === req.user._id.toString();

  if (!isOwner && !isAdmin && !isProvider) {
    throw new ApiError(403, 'Forbidden: cannot access this receipt.');
  }

  const transaction = await WalletTransaction.findOne({
    bookingId: booking._id,
    type: 'debit',
  }).sort({ createdAt: -1 });

  const baseUrl = env.appUrl && env.appUrl !== 'MY_APP_URL' ? env.appUrl : 'http://localhost:3000';
  const publicTrackUrl = `${baseUrl.replace(/\/$/, '')}/track/${booking.trackingNumber}`;
  const qrCodeDataUrl = await QRCode.toDataURL(publicTrackUrl, {
    width: 180,
    margin: 1,
    color: { dark: '#0B044B', light: '#FFFFFF' },
  });

  return sendResponse(res, 200, 'Booking receipt generated.', {
    receipt: {
      receiptNumber: transaction?.receiptNumber || `RCP-${booking.trackingNumber}`,
      trackingNumber: booking.trackingNumber,
      bookingStatus: booking.status,
      paymentStatus: booking.paymentStatus,
      amount: booking.amount,
      currency: 'PKR',
      paidAt: booking.paidAt || transaction?.createdAt || null,
      serviceTitle: booking.serviceId?.title,
      categoryName: booking.categoryId?.name,
      providerName: booking.providerId?.businessName,
      providerVerified: booking.providerId?.verificationStatus === 'verified',
      customerName: booking.customerId?.name,
      area: booking.area,
      scheduledDate: booking.scheduledDate,
      scheduledTime: booking.scheduledTime,
      publicTrackUrl,
      qrCodeDataUrl,
    },
  });
});

export const submitReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid booking ID.');
  }

  const rating = Number(req.body.rating);
  const comment = cleanString(req.body.comment || '', 500);

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError(400, 'Rating must be an integer between 1 and 5.');
  }

  const booking = await Booking.findById(id);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }
  if (booking.customerId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Only the booking customer can submit a review.');
  }
  if (booking.status !== 'Completed') {
    throw new ApiError(400, 'You can review a provider only after the booking is Completed.');
  }
  if (booking.hasReview) {
    throw new ApiError(409, 'A review has already been submitted for this booking.');
  }

  const review = await Review.create({
    bookingId: booking._id,
    customerId: req.user._id,
    providerId: booking.providerId,
    rating,
    comment,
  });

  booking.hasReview = true;
  await booking.save();

  // Rating aggregation pipeline
  const stats = await Review.aggregate([
    { $match: { providerId: booking.providerId } },
    {
      $group: {
        _id: '$providerId',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (stats.length) {
    await Provider.findByIdAndUpdate(booking.providerId, {
      ratingAverage: Number(stats[0].avgRating.toFixed(2)),
      ratingCount: stats[0].count,
    });
  }

  return sendResponse(res, 201, 'Thank you! Your review has been published.', { review });
});

export const getPublicTracking = asyncHandler(async (req, res) => {
  const trackingNumber = cleanString(req.params.trackingNumber, 40).toUpperCase();
  if (!trackingNumber) {
    throw new ApiError(400, 'Tracking number is required.');
  }

  const booking = await Booking.findOne({ trackingNumber })
    .populate('serviceId', 'title durationMinutes')
    .populate('categoryId', 'name')
    .populate('providerId', 'businessName verificationStatus ratingAverage');

  if (!booking) {
    throw new ApiError(404, `No booking found with tracking number ${trackingNumber}.`);
  }

  const history = await BookingStatusHistory.find({ bookingId: booking._id })
    .select('status changedByRole timestamp')
    .sort({ timestamp: 1 });

  // Return strictly limited non-PII public fields
  return sendResponse(res, 200, 'Public tracking summary retrieved.', {
    tracking: {
      trackingNumber: booking.trackingNumber,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      serviceTitle: booking.serviceId?.title,
      categoryName: booking.categoryId?.name,
      area: booking.area,
      city: booking.city,
      scheduledDate: booking.scheduledDate,
      scheduledTime: booking.scheduledTime,
      providerBusinessName: booking.providerId?.businessName,
      providerVerified: booking.providerId?.verificationStatus === 'verified',
      timeline: history,
    },
  });
});
