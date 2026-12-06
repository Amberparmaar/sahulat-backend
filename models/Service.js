import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    price: {
      type: Number,
      required: [true, 'Service price in PKR is required'],
      min: [100, 'Minimum service price is PKR 100'],
      max: [500000, 'Maximum service price exceeded'],
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: 15,
      max: 480,
    },
    areaTags: [
      {
        type: String,
        trim: true,
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

serviceSchema.index({ categoryId: 1, isActive: 1 });

export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
