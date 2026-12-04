import mongoose from 'mongoose';

const CategoryProductEmbeddedSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    image: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false },
);

const CategoryFeaturedSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    image: { type: String, default: '' },
    description: { type: String, default: '' },
    details: { type: [String], default: [] },
    sizes: { type: [String], default: [] },
  },
  { _id: false },
);

const SubcategoryEmbeddedSchema = new mongoose.Schema(
  {
    id: { type: String, default: '' },
    name: { type: String, required: true },
    slug: { type: String, default: '' },
    image: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false },
);

const CategorySchema = new mongoose.Schema(
  {
    slug: { type: String, unique: true, index: true, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    bannerUrl: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    gradientFrom: { type: String, default: '' },
    gradientTo: { type: String, default: '' },
    heroVideo: { type: String, default: '' },
    heroBadge: { type: String, default: '' },
    featured: { type: CategoryFeaturedSchema, default: {} },
    products: { type: [CategoryProductEmbeddedSchema], default: [] },
    subcategories: { type: [SubcategoryEmbeddedSchema], default: [] },
    status: { type: String, enum: ['published', 'draft'], default: 'published', index: true },
    sortOrder: { type: Number, default: 0, index: true },
    isFeatured: { type: Boolean, default: true },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      metaKeywords: { type: String, default: '' },
      ogImage: { type: String, default: '' },
      canonicalUrl: { type: String, default: '' },
      robots: { type: String, default: 'index, follow' },
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'categories' },
);

export const Category = mongoose.models.Category || mongoose.model('Category', CategorySchema);
