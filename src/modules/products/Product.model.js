import mongoose from 'mongoose';

const PricingTierSchema = new mongoose.Schema(
  {
    tierLabel: { type: String, required: true },
    minQty: { type: Number, default: 1 },
    maxQty: { type: Number, default: null },
    unitPriceUsd: { type: Number, default: null },
    turnaroundDays: { type: String, default: '' },
  },
  { _id: false },
);

const ProductSpecSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    value: { type: String, required: true },
  },
  { _id: false },
);

const ProductSchema = new mongoose.Schema(
  {
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true, default: null },
    categorySlug: { type: String, required: true, index: true, lowercase: true, trim: true },
    legacyId: { type: String, index: true, default: '' },
    sku: { type: String, index: true, default: '' },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    shortDescription: { type: String, default: '' },
    description: { type: String, default: '' },
    fabricSpec: { type: String, default: '' },
    gsmWeight: { type: String, default: '' },
    moq: { type: Number, default: 1 },
    leadTimeDays: { type: String, default: '15–25 days bulk (10 days sample)' },
    printingMethods: { type: [String], default: ['Sublimation', 'Tackle Twill', 'Embroidery', 'Screen Print'] },
    sizes: { type: [String], default: ['YXS', 'YS', 'YM', 'YL', 'YXL', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'] },
    pricingTiers: { type: [PricingTierSchema], default: [] },
    primaryImage: { type: String, default: '' },
    gallery: { type: [String], default: [] },
    videoUrl: { type: String, default: '' },
    specifications: { type: [ProductSpecSchema], default: [] },
    customizationOptions: { type: [String], default: [] },
    isFeatured: { type: Boolean, default: false, index: true },
    status: { type: String, enum: ['published', 'draft', 'archived'], default: 'published', index: true },
    sortOrder: { type: Number, default: 0, index: true },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      metaKeywords: { type: String, default: '' },
      ogImage: { type: String, default: '' },
      canonicalUrl: { type: String, default: '' },
      robots: { type: String, default: 'index, follow' },
    },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'products' },
);

ProductSchema.index({ name: 'text', shortDescription: 'text', description: 'text', categorySlug: 'text' });

export const Product = mongoose.models.Product || mongoose.model('Product', ProductSchema);
