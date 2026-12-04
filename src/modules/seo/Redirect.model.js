import mongoose from 'mongoose';

const RedirectSchema = new mongoose.Schema(
  {
    fromPath: { type: String, required: true, unique: true, trim: true, lowercase: true },
    toPath: { type: String, required: true, trim: true },
    statusCode: { type: Number, enum: [301, 302], default: 301 },
    isActive: { type: Boolean, default: true, index: true },
    hitsCount: { type: Number, default: 0 },
    note: { type: String, default: '' },
  },
  { timestamps: true, collection: 'redirects' },
);

export const Redirect = mongoose.models.Redirect || mongoose.model('Redirect', RedirectSchema);
