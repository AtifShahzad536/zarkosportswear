import { Category } from './Category.model.js';
import { Product } from '../products/Product.model.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { slugify } from '../../utils/slugify.js';
import { logActivity } from '../audit/audit.service.js';

export const listPublicCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find({ deletedAt: null, status: { $ne: 'draft' } })
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  // Direct compatibility format alongside structured envelope
  if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ categories });
  }
  return ok(res, { categories });
});

export const getPublicCategoryBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const category = await Category.findOne({ slug, deletedAt: null, status: { $ne: 'draft' } }).lean();
  if (!category) return fail(res, 404, 'Category not found', 'NOT_FOUND');

  // Enrich embedded products with normalized catalog records if available
  const normalizedProducts = await Product.find({
    categorySlug: slug,
    deletedAt: null,
    status: 'published',
  })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();

  if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ category, normalizedProducts });
  }
  return ok(res, { category, normalizedProducts });
});

export const listAdminCategories = asyncHandler(async (req, res) => {
  const includeDeleted = req.query.includeDeleted === 'true';
  const filter = includeDeleted ? {} : { deletedAt: null };
  const categories = await Category.find(filter).sort({ sortOrder: 1, name: 1 }).lean();

  if (req.originalUrl.startsWith('/api/admin/categories') && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ categories });
  }
  return ok(res, { categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const slug = slugify(req.body?.slug || name);
  if (!name || !slug) return fail(res, 400, 'Category name and slug are required', 'VALIDATION_ERROR');

  const existing = await Category.findOne({ slug });
  if (existing && !existing.deletedAt) {
    return fail(res, 409, 'Category slug already exists', 'DUPLICATE_KEY');
  }

  const count = await Category.countDocuments({ deletedAt: null });
  const category = await Category.create({
    name,
    slug,
    description: req.body?.description || '',
    bannerUrl: req.body?.bannerUrl || '',
    thumbnailUrl: req.body?.thumbnailUrl || '',
    gradientFrom: req.body?.gradientFrom || '#000000',
    gradientTo: req.body?.gradientTo || '#111111',
    heroVideo: req.body?.heroVideo || '',
    heroBadge: req.body?.heroBadge || '',
    featured: req.body?.featured || {},
    subcategories: Array.isArray(req.body?.subcategories) ? req.body.subcategories : [],
    status: req.body?.status || 'published',
    sortOrder: req.body?.sortOrder ?? count + 1,
    isFeatured: req.body?.isFeatured ?? true,
    seo: req.body?.seo || {},
  });

  await logActivity({ req, action: 'create', module: 'categories', targetId: category._id, targetLabel: category.name });
  return created(res, { category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const lookup = req.params.id
    ? { _id: req.params.id, deletedAt: null }
    : { slug: String(req.params.slug || '').toLowerCase(), deletedAt: null };

  const category = await Category.findOne(lookup);
  if (!category) return fail(res, 404, 'Category not found', 'NOT_FOUND');

  const allowed = [
    'name',
    'description',
    'bannerUrl',
    'thumbnailUrl',
    'gradientFrom',
    'gradientTo',
    'heroVideo',
    'heroBadge',
    'featured',
    'subcategories',
    'status',
    'sortOrder',
    'isFeatured',
    'seo',
  ];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) {
      category[field] = req.body[field];
    }
  });
  if (req.body.slug && slugify(req.body.slug) !== category.slug) {
    const newSlug = slugify(req.body.slug);
    await Product.updateMany({ categorySlug: category.slug }, { $set: { categorySlug: newSlug } });
    category.slug = newSlug;
  }

  await category.save();
  await logActivity({ req, action: 'update', module: 'categories', targetId: category._id, targetLabel: category.name });
  return ok(res, { category }, 'Category updated');
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const lookup = req.params.id
    ? { _id: req.params.id, deletedAt: null }
    : { slug: String(req.params.slug || '').toLowerCase(), deletedAt: null };

  const category = await Category.findOne(lookup);
  if (!category) return fail(res, 404, 'Category not found', 'NOT_FOUND');

  category.deletedAt = new Date();
  category.status = 'draft';
  await category.save();

  await logActivity({ req, action: 'delete', module: 'categories', targetId: category._id, targetLabel: category.name });
  return ok(res, {}, 'Category archived safely');
});
