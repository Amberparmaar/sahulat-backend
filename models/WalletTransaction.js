import mongoose from 'mongoose';

const walletTransactionSchema = new mongoose.Schema(
  {
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Wallet',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: ['credit', 'debit', 'refund', 'payout'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [1, 'Transaction amount must be positive'],
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
    },
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 250,
    },
    status: {
      type: String,
      enum: ['completed', 'failed'],
      default: 'completed',
    },
  },
  { timestamps: true }
);

walletTransactionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
walletTransactionSchema.index({ createdAt: -1 });

export const WalletTransaction =
  mongoose.models.WalletTransaction ||
  mongoose.model('WalletTransaction', walletTransactionSchema);
