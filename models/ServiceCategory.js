import mongoose from 'mongoose';

const serviceCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      unique: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    icon: {
      type: String,
      default: 'Wrench',
    },
    group: {
      type: String,
      enum: ['Home Services', 'Health & Care', 'Tutoring & Bills', 'Other'],
      default: 'Home Services',
    },
    basePriceMin: {
      type: Number,
      default: 800,
      min: 0,
    },
    basePriceMax: {
      type: Number,
      default: 5000,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const ServiceCategory =
  mongoose.models.ServiceCategory || mongoose.model('ServiceCategory', serviceCategorySchema);
