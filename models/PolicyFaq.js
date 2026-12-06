import mongoose from 'mongoose';

const policyFaqSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Booking', 'Payments', 'Verification', 'Safety', 'General'],
      default: 'General',
    },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true, trim: true },
    audience: {
      type: String,
      enum: ['all', 'customer', 'provider'],
      default: 'all',
    },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const PolicyFaq =
  mongoose.models.PolicyFaq || mongoose.model('PolicyFaq', policyFaqSchema);
