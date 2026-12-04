import mongoose from 'mongoose';

const SocialLinkSchema = new mongoose.Schema(
  {
    platform: {
      type: String,
      required: true,
      enum: ['facebook', 'instagram', 'whatsapp', 'email', 'youtube', 'tiktok', 'linkedin', 'x', 'custom'],
      lowercase: true,
    },
    label: { type: String, required: true, trim: true },
    handle: { type: String, default: '', trim: true },
    url: { type: String, required: true, trim: true },
    icon: { type: String, default: '' },
    placement: {
      type: String,
      enum: ['all', 'hero', 'header', 'footer', 'contact'],
      default: 'all',
      index: true,
    },
    openInNewTab: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    clicksCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'social_links' },
);

export const SocialLink = mongoose.models.SocialLink || mongoose.model('SocialLink', SocialLinkSchema);
