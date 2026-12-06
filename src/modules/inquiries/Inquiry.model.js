import mongoose from 'mongoose';

const InquirySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['custom', '3d_design', 'contact', 'club_store_registration', 'quote', 'mockup'],
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, default: '' },
    company: { type: String, default: '' },
    sport: { type: String, default: '' },
    quantity: { type: Number, default: null },
    country: { type: String, default: '' },
    sourcePage: { type: String, default: '' },
    message: { type: String, default: '' },
    fileUrl: { type: String, default: '' },
    attachments: { type: [String], default: [] },
    modelName: { type: String, default: '' },
    modelUrl: { type: String, default: '' },
    roster: { type: [mongoose.Schema.Types.Mixed], default: [] },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    layersMetadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    designConfig: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      default: 'Pending',
      enum: ['Pending', 'New', 'In Review', 'Contacted', 'Quoted', 'Processing', 'Converted', 'Completed', 'Archived', 'Cancelled'],
      index: true,
    },
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    tags: { type: [String], default: [] },
    admin_note: { type: String, default: '' },
    isArchived: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'inquiries' },
);

InquirySchema.index({ createdAt: -1 });

export const Inquiry = mongoose.models.Inquiry || mongoose.model('Inquiry', InquirySchema);
