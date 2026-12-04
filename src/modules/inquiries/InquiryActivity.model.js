import mongoose from 'mongoose';

const InquiryActivitySchema = new mongoose.Schema(
  {
    inquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inquiry', required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: 'System' },
    action: { type: String, required: true },
    summary: { type: String, required: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'inquiry_activities' },
);

export const InquiryActivity =
  mongoose.models.InquiryActivity || mongoose.model('InquiryActivity', InquiryActivitySchema);
