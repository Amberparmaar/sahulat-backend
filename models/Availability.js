import mongoose from 'mongoose';

const availabilitySchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    timeSlots: [
      {
        startTime: { type: String, required: true }, // HH:mm
        endTime: { type: String, required: true },   // HH:mm
        isBlocked: { type: Boolean, default: false },
        bookingId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Booking',
          default: null,
        },
      },
    ],
  },
  { timestamps: true }
);

availabilitySchema.index({ providerId: 1, date: 1 }, { unique: true });

export const Availability =
  mongoose.models.Availability || mongoose.model('Availability', availabilitySchema);
