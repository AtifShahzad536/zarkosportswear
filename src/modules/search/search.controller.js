import { Product } from '../products/Product.model.js';
import { Category } from '../categories/Category.model.js';
import { Blog } from '../blogs/Blog.model.js';
import { Page } from '../pages/Page.model.js';
import { asyncHandler, ok } from '../../utils/apiResponse.js';
import { escapeRegex } from '../../utils/slugify.js';

export const searchCatalog = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return ok(res, { query: '', products: [], categories: [], blogs: [], pages: [] });
  }
  const rx = new RegExp(escapeRegex(q), 'i');

  const [products, categories, blogs, pages] = await Promise.all([
    Product.find({
      deletedAt: null,
      status: 'published',
      $or: [{ name: rx }, { shortDescription: rx }, { description: rx }, { categorySlug: rx }, { sku: rx }],
    })
      .limit(24)
      .lean(),
    Category.find({
      deletedAt: null,
      status: { $ne: 'draft' },
      $or: [{ name: rx }, { description: rx }, { slug: rx }],
    })
      .select('slug name thumbnailUrl featured')
      .limit(12)
      .lean(),
    Blog.find({
      deletedAt: null,
      $or: [{ status: { $exists: false } }, { status: 'published' }],
      $and: [{ $or: [{ title: rx }, { excerpt: rx }, { tags: rx }] }],
    })
      .select('slug title excerpt coverImage createdAt')
      .limit(10)
      .lean(),
    Page.find({
      deletedAt: null,
      status: 'published',
      $or: [{ title: rx }, { slug: rx }, { 'seo.metaDescription': rx }],
    })
      .select('slug title seo')
      .limit(10)
      .lean(),
  ]);

  return ok(res, { query: q, products, categories, blogs, pages });
});
