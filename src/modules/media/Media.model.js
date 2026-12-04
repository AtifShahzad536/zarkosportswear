import mongoose from 'mongoose';

const MediaSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true, unique: true, index: true },
    assetId: { type: String, default: '' },
    secureUrl: { type: String, required: true },
    originalUrl: { type: String, default: '' },
    optimizedUrl: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    mediumUrl: { type: String, default: '' },
    largeUrl: { type: String, default: '' },
    posterUrl: { type: String, default: '' },
    hlsUrl: { type: String, default: '' },
    resourceType: { type: String, enum: ['image', 'video', 'raw'], default: 'image', index: true },
    format: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    duration: { type: Number, default: 0 },
    folder: { type: String, default: 'zarkowear/uploads', index: true },
    originalFilename: { type: String, default: '' },
    title: { type: String, default: '' },
    altText: { type: String, default: '' },
    caption: { type: String, default: '' },
    tags: { type: [String], default: [] },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'media' },
);

MediaSchema.index({ title: 'text', altText: 'text', originalFilename: 'text', folder: 'text' });

export const Media = mongoose.models.Media || mongoose.model('Media', MediaSchema);
