import mongoose from 'mongoose';

const adminInviteSchema = new mongoose.Schema(
  {
    codeHash: {
      type: String,
      required: true,
      unique: true,
    },
    label: {
      type: String,
      trim: true,
      default: 'Admin Onboarding Invite',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    usedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

export const AdminInvite =
  mongoose.models.AdminInvite || mongoose.model('AdminInvite', adminInviteSchema);
