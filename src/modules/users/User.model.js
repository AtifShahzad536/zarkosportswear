import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'ZARKO Admin', trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    // Keeps legacy 'admin' compatibility alongside modular RBAC roles
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'editor', 'media_manager', 'sales_manager', 'viewer'],
      default: 'editor',
    },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null },
    customPermissions: { type: [String], default: [] },
    avatarUrl: { type: String, default: '' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: '' },
    resetTokenHash: { type: String, default: '' },
    resetTokenExpiresAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' },
);

export const User = mongoose.models.User || mongoose.model('User', UserSchema);
