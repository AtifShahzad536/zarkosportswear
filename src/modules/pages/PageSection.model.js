import mongoose from 'mongoose';

const PageSectionSchema = new mongoose.Schema(
  {
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Page', required: true, index: true },
    pageSlug: { type: String, required: true, index: true, lowercase: true, trim: true },
    sectionKey: { type: String, required: true, trim: true },
    sectionType: {
      type: String,
      enum: [
        'hero',
        'sport_grid',
        'pro_specs',
        'quality_control',
        'fabric_matrix',
        'size_chart',
        'club_partner_cta',
        'process_steps',
        'export_markets',
        'gallery_mosaic',
        'start_order_cta',
        'faq_accordion',
        'rich_text',
        'stats_bar',
        'testimonials',
        'video_showcase',
        'custom_banner',
      ],
      default: 'custom_banner',
    },
    badge: { type: String, default: '' },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    body: { type: String, default: '' },
    ctaLabel: { type: String, default: '' },
    ctaUrl: { type: String, default: '' },
    secondaryCtaLabel: { type: String, default: '' },
    secondaryCtaUrl: { type: String, default: '' },
    mediaUrls: { type: [String], default: [] },
    items: { type: [mongoose.Schema.Types.Mixed], default: [] },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
    layoutVariant: { type: String, default: 'default' },
    sortOrder: { type: Number, default: 0, index: true },
    isVisible: { type: Boolean, default: true, index: true },
    status: { type: String, enum: ['draft', 'published'], default: 'published' },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'page_sections' },
);

PageSectionSchema.index({ pageId: 1, sortOrder: 1 });

export const PageSection = mongoose.models.PageSection || mongoose.model('PageSection', PageSectionSchema);
