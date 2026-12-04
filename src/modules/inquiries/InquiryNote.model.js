import mongoose from 'mongoose';

const InquiryNoteSchema = new mongoose.Schema(
  {
    inquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inquiry', required: true, index: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, default: 'Admin' },
    note: { type: String, required: true, trim: true },
  },
  { timestamps: true, collection: 'inquiry_notes' },
);

export const InquiryNote = mongoose.models.InquiryNote || mongoose.model('InquiryNote', InquiryNoteSchema);
