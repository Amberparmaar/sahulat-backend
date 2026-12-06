import mongoose from 'mongoose';

const walletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    balance: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Wallet balance cannot be negative'],
    },
    currency: {
      type: String,
      default: 'PKR',
      immutable: true,
    },
  },
  { timestamps: true }
);

export const Wallet = mongoose.models.Wallet || mongoose.model('Wallet', walletSchema);
