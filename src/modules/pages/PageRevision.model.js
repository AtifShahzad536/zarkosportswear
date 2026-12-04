import mongoose from 'mongoose';

const PageRevisionSchema = new mongoose.Schema(
  {
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Page', required: true, index: true },
    versionNumber: { type: Number, required: true },
    note: { type: String, default: '' },
    snapshot: {
      title: { type: String, default: '' },
      status: { type: String, default: 'draft' },
      seo: { type: mongoose.Schema.Types.Mixed, default: {} },
      sections: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdByEmail: { type: String, default: 'system' },
  },
  { timestamps: true, collection: 'page_revisions' },
);

PageRevisionSchema.index({ pageId: 1, versionNumber: -1 });

export const PageRevision = mongoose.models.PageRevision || mongoose.model('PageRevision', PageRevisionSchema);
