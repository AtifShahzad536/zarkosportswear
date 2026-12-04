import mongoose from 'mongoose';

const BlogCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'blog_categories' },
);

export const BlogCategory =
  mongoose.models.BlogCategory || mongoose.model('BlogCategory', BlogCategorySchema);
