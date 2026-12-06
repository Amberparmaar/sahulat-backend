import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    docType: {
      type: String,
      enum: ['cnic_front', 'cnic_back', 'certificate', 'license', 'other'],
      required: true,
    },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    originalName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    storageMode: { type: String, enum: ['cloudinary', 'preview-inline'], default: 'cloudinary' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const providerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    businessName: {
      type: String,
      required: [true, 'Business or professional name is required'],
      trim: true,
      maxlength: 120,
    },
    bio: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceCategory',
      },
    ],
    areas: [
      {
        type: String,
        trim: true,
      },
    ],
    city: {
      type: String,
      trim: true,
      default: 'Karachi',
    },
    cnicNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: 25,
    },
    experienceYears: {
      type: Number,
      default: 1,
      min: 0,
      max: 60,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verificationNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    documents: [documentSchema],
    isAvailable: {
      type: Boolean,
      default: true,
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalCompletedJobs: {
      type: Number,
      default: 0,
      min: 0,
    },
    earningsTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

providerSchema.index({ verificationStatus: 1, areas: 1 });
providerSchema.index({ categories: 1 });

export const Provider = mongoose.models.Provider || mongoose.model('Provider', providerSchema);
