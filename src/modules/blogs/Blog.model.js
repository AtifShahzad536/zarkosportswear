import mongoose from 'mongoose';

const BlogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    content: { type: String, required: true },
    excerpt: { type: String, required: true },
    coverImage: { type: String, default: '' },
    author: { type: String, default: 'ZARKO Sportswear Editorial' },
    tags: { type: [String], default: [] },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'BlogCategory', default: null },
    categoryName: { type: String, default: 'Manufacturing & Gear' },
    status: { type: String, enum: ['draft', 'published', 'scheduled'], default: 'published', index: true },
    featured: { type: Boolean, default: false },
    readTimeMinutes: { type: Number, default: 4 },
    publishedAt: { type: Date, default: null },
    scheduledFor: { type: Date, default: null },
    viewsCount: { type: Number, default: 0 },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      metaKeywords: { type: String, default: '' },
      ogImage: { type: String, default: '' },
      canonicalUrl: { type: String, default: '' },
    },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'blogs' },
);

export const Blog = mongoose.models.Blog || mongoose.model('Blog', BlogSchema);
