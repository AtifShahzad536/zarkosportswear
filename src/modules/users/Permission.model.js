import mongoose from 'mongoose';

const PermissionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    module: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
  },
  { timestamps: true, collection: 'permissions' },
);

export const Permission = mongoose.models.Permission || mongoose.model('Permission', PermissionSchema);
