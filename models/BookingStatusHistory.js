import mongoose from 'mongoose';
import { BOOKING_STATUSES } from './Booking.js';

const bookingStatusHistorySchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
      immutable: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    changedByRole: {
      type: String,
      enum: ['customer', 'provider', 'admin'],
      required: true,
      immutable: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
      immutable: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  { timestamps: false }
);

const rejectMutation = function (next) {
  next(new Error('BookingStatusHistory records are immutable and cannot be modified or deleted.'));
};

bookingStatusHistorySchema.pre('updateOne', rejectMutation);
bookingStatusHistorySchema.pre('updateMany', rejectMutation);
bookingStatusHistorySchema.pre('findOneAndUpdate', rejectMutation);
bookingStatusHistorySchema.pre('deleteOne', rejectMutation);
bookingStatusHistorySchema.pre('deleteMany', rejectMutation);
bookingStatusHistorySchema.pre('findOneAndDelete', rejectMutation);

bookingStatusHistorySchema.index({ bookingId: 1, timestamp: 1 });

export const BookingStatusHistory =
  mongoose.models.BookingStatusHistory ||
  mongoose.model('BookingStatusHistory', bookingStatusHistorySchema);
