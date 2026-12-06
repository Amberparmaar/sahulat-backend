import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Booking } from '../models/Booking.js';
import { Provider } from '../models/Provider.js';
import { getNextSequence } from '../models/Counter.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString, isValidObjectId } from '../utils/sanitize.js';
import { createAndDispatchNotification } from '../utils/notificationService.js';
import { sendTransactionalEmail } from '../utils/mailer.js';

export const getMyWallet = asyncHandler(async (req, res) => {
  let wallet = await Wallet.findOne({ userId: req.user._id });
  if (!wallet) {
    wallet = await Wallet.create({ userId: req.user._id, balance: 0, currency: 'PKR' });
  }

  const transactions = await WalletTransaction.find({ userId: req.user._id })
    .populate('bookingId', 'trackingNumber status')
    .sort({ createdAt: -1 })
    .limit(50);

  return sendResponse(res, 200, 'Wallet details retrieved.', {
    wallet,
    transactions,
  });
});

export const topUpWallet = asyncHandler(async (req, res) => {
  const amount = Number(req.body.amount);
  const idempotencyKey = cleanString(
    req.headers['idempotency-key'] || req.body.idempotencyKey || '',
    120
  );

  if (!Number.isFinite(amount) || amount < 100 || amount > 100000) {
    throw new ApiError(400, 'Top-up amount must be between PKR 100 and PKR 100,000.');
  }

  if (idempotencyKey) {
    const existingTx = await WalletTransaction.findOne({
      userId: req.user._id,
      idempotencyKey,
    });
    if (existingTx) {
      const wallet = await Wallet.findOne({ userId: req.user._id });
      return sendResponse(res, 200, 'Idempotent top-up already processed.', {
        wallet,
        transaction: existingTx,
        idempotentReplay: true,
      });
    }
  }

  const roundedAmount = Math.round(amount);
  const wallet = await Wallet.findOneAndUpdate(
    { userId: req.user._id },
    { $inc: { balance: roundedAmount } },
    { new: true, upsert: true }
  );

  const seq = await getNextSequence('receipt_2026');
  const receiptNumber = `RCP-2026-${String(seq).padStart(4, '0')}`;

  const tx = await WalletTransaction.create({
    walletId: wallet._id,
    userId: req.user._id,
    type: 'credit',
    amount: roundedAmount,
    balanceAfter: wallet.balance,
    idempotencyKey: idempotencyKey || undefined,
    receiptNumber,
    description: 'Simulated Sahulat Wallet Top-Up',
    status: 'completed',
  });

  return sendResponse(res, 201, 'Sahulat Wallet topped up successfully.', {
    wallet,
    transaction: tx,
    idempotentReplay: false,
  });
});

export const payForBooking = asyncHandler(async (req, res) => {
  const { bookingId } = req.params;
  if (!isValidObjectId(bookingId)) {
    throw new ApiError(400, 'Invalid booking ID.');
  }

  const idempotencyKey = cleanString(
    req.headers['idempotency-key'] || req.body.idempotencyKey || '',
    120
  );
  if (!idempotencyKey) {
    throw new ApiError(400, 'Idempotency-Key is required to process wallet payments safely.');
  }

  // 1. Check idempotency key first — prevent double charge on retries
  const existingTx = await WalletTransaction.findOne({
    userId: req.user._id,
    idempotencyKey,
  });
  if (existingTx) {
    const [wallet, booking] = await Promise.all([
      Wallet.findOne({ userId: req.user._id }),
      Booking.findById(bookingId),
    ]);
    return sendResponse(res, 200, 'Payment already processed (idempotent retry safe).', {
      wallet,
      transaction: existingTx,
      booking,
      idempotentReplay: true,
    });
  }

  // 2. Load & verify booking ownership and state
  const booking = await Booking.findById(bookingId).populate('serviceId', 'title');
  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }
  if (booking.customerId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Forbidden: you can only pay for your own bookings.');
  }
  if (booking.status === 'Cancelled') {
    throw new ApiError(400, 'Cannot pay for a cancelled booking.');
  }
  if (booking.paymentStatus === 'Paid') {
    const existingBookingTx = await WalletTransaction.findOne({
      bookingId: booking._id,
      userId: req.user._id,
      type: 'debit',
    });
    const wallet = await Wallet.findOne({ userId: req.user._id });
    return sendResponse(res, 200, 'This booking is already paid.', {
      wallet,
      transaction: existingBookingTx,
      booking,
      idempotentReplay: true,
    });
  }

  // 3. Atomic balance deduction on server (never trust client balance/amount)
  const amountDue = booking.amount;
  const updatedWallet = await Wallet.findOneAndUpdate(
    { userId: req.user._id, balance: { $gte: amountDue } },
    { $inc: { balance: -amountDue } },
    { new: true }
  );

  if (!updatedWallet) {
    throw new ApiError(
      400,
      `Insufficient Sahulat Wallet balance for PKR ${amountDue.toLocaleString()}. Please top up your wallet.`
    );
  }

  const seq = await getNextSequence('receipt_2026');
  const receiptNumber = `RCP-2026-${String(seq).padStart(4, '0')}`;

  let tx;
  try {
    tx = await WalletTransaction.create({
      walletId: updatedWallet._id,
      userId: req.user._id,
      bookingId: booking._id,
      type: 'debit',
      amount: amountDue,
      balanceAfter: updatedWallet.balance,
      idempotencyKey,
      receiptNumber,
      description: `Payment for ${booking.serviceId?.title || 'Service'} (${booking.trackingNumber})`,
      status: 'completed',
    });
  } catch (err) {
    // Handle concurrent race condition on duplicate idempotencyKey
    if (err.code === 11000) {
      await Wallet.findByIdAndUpdate(updatedWallet._id, { $inc: { balance: amountDue } });
      const replayTx = await WalletTransaction.findOne({ userId: req.user._id, idempotencyKey });
      const latestWallet = await Wallet.findOne({ userId: req.user._id });
      return sendResponse(res, 200, 'Payment already processed (concurrent retry prevented).', {
        wallet: latestWallet,
        transaction: replayTx,
        booking,
        idempotentReplay: true,
      });
    }
    throw err;
  }

  booking.paymentStatus = 'Paid';
  booking.paidAt = new Date();
  await booking.save();

  const provider = await Provider.findById(booking.providerId);
  if (provider?.userId) {
    await createAndDispatchNotification({
      userId: provider.userId,
      title: 'Booking Payment Received',
      message: `Customer paid PKR ${amountDue.toLocaleString()} for ${booking.trackingNumber}.`,
      type: 'payment',
      relatedBookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });
  }

  await createAndDispatchNotification({
    userId: req.user._id,
    title: 'Payment Receipt Issued',
    message: `Paid PKR ${amountDue.toLocaleString()} for ${booking.trackingNumber} (Receipt ${receiptNumber}).`,
    type: 'payment',
    relatedBookingId: booking._id,
    trackingNumber: booking.trackingNumber,
  });

  sendTransactionalEmail({
    to: req.user.email,
    subject: `Sahulat Receipt ${receiptNumber} — ${booking.trackingNumber}`,
    html: `<p>Payment of <strong>PKR ${amountDue.toLocaleString()}</strong> received for booking <strong>${booking.trackingNumber}</strong>. Receipt ID: <strong>${receiptNumber}</strong>.</p>`,
  });

  return sendResponse(res, 200, 'Payment completed successfully.', {
    wallet: updatedWallet,
    transaction: tx,
    booking,
    idempotentReplay: false,
  });
});
