import { Product } from './Product.model.js';
import { Category } from '../categories/Category.model.js';
import { asyncHandler, created, fail, ok, parsePagination } from '../../utils/apiResponse.js';
import { escapeRegex, slugify } from '../../utils/slugify.js';
import { logActivity } from '../audit/audit.service.js';

/**
 * Keeps embedded Category.products synchronized with normalized Product documents
 * so legacy category-driven routes remain 100% consistent.
 */
async function syncEmbeddedCategoryProduct(productDoc) {
  if (!productDoc?.categorySlug) return;
  const cat = await Category.findOne({ slug: productDoc.categorySlug });
  if (!cat) return;

  const legacyId = productDoc.legacyId || String(productDoc._id);
  const entry = {
    id: legacyId,
    name: productDoc.name,
    image: productDoc.primaryImage || productDoc.gallery?.[0] || '',
    description: productDoc.shortDescription || productDoc.description || '',
  };

  const idx = (cat.products || []).findIndex((p) => p.id === legacyId);
  if (productDoc.deletedAt || productDoc.status === 'archived') {
    if (idx !== -1) cat.products.splice(idx, 1);
  } else if (idx !== -1) {
    cat.products[idx] = entry;
  } else {
    cat.products.push(entry);
  }
  await cat.save();
}

export const listPublicProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 24, maxLimit: 100 });
  const filter = { deletedAt: null, status: 'published' };

  if (req.query.category) filter.categorySlug = String(req.query.category).toLowerCase();
  if (req.query.featured === 'true') filter.isFeatured = true;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { shortDescription: rx }, { description: rx }, { categorySlug: rx }, { sku: rx }];
  }

  const [items, total] = await Promise.all([
    Product.find(filter).sort({ isFeatured: -1, sortOrder: 1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  return ok(res, { items }, 'Published products', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const getPublicProductByKey = asyncHandler(async (req, res) => {
  const key = String(req.params.id || req.params.slug || '').trim();
  const isObjId = /^[a-f\d]{24}$/i.test(key);
  const product = await Product.findOne({
    deletedAt: null,
    status: 'published',
    $or: [
      ...(isObjId ? [{ _id: key }] : []),
      { slug: key.toLowerCase() },
      { legacyId: key },
    ],
  }).lean();

  if (product) {
    if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
      return res.json({ product });
    }
    return ok(res, { product });
  }

  // Fallback lookup across legacy Category embedded products
  const cat = await Category.findOne({ 'products.id': key, deletedAt: null }).lean();
  const embedded = cat?.products?.find((p) => p.id === key);
  if (!embedded) return fail(res, 404, 'Product not found', 'NOT_FOUND');

  const mapped = {
    id: embedded.id,
    legacyId: embedded.id,
    name: embedded.name,
    image: embedded.image,
    primaryImage: embedded.image,
    description: embedded.description,
    categorySlug: cat.slug,
    categoryName: cat.name,
  };
  if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ product: mapped });
  }
  return ok(res, { product: mapped });
});

export const listAdminProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const filter = { deletedAt: null };

  if (req.query.category) filter.categorySlug = String(req.query.category).toLowerCase();
  if (req.query.status && ['published', 'draft', 'archived'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.featured === 'true') filter.isFeatured = true;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { shortDescription: rx }, { categorySlug: rx }];
  }

  const [items, total] = await Promise.all([
    Product.find(filter).sort({ categorySlug: 1, sortOrder: 1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  return ok(res, { items }, 'Admin products', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const createProduct = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const categorySlug = String(req.body?.categorySlug || req.params?.slug || '').trim().toLowerCase();
  if (!name || !categorySlug) {
    return fail(res, 400, 'Product name and categorySlug are required', 'VALIDATION_ERROR');
  }

  const cat = await Category.findOne({ slug: categorySlug });
  const legacyId = String(req.body?.legacyId || req.body?.id || `${slugify(name)}-${Date.now().toString(36)}`);
  const baseSlug = slugify(req.body?.slug || `${categorySlug}-${name}`);
  const uniqueSlug = (await Product.exists({ slug: baseSlug })) ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const product = await Product.create({
    categoryId: cat?._id || null,
    categorySlug,
    legacyId,
    sku: req.body?.sku || `ZK-${legacyId.slice(0, 8).toUpperCase()}`,
    name,
    slug: uniqueSlug,
    shortDescription: req.body?.shortDescription || req.body?.description?.slice(0, 220) || '',
    description: req.body?.description || '',
    fabricSpec: req.body?.fabricSpec || '',
    gsmWeight: req.body?.gsmWeight || '',
    moq: Number(req.body?.moq) || 1,
    leadTimeDays: req.body?.leadTimeDays || '15–25 days bulk (10 days sample)',
    printingMethods: Array.isArray(req.body?.printingMethods) ? req.body.printingMethods : undefined,
    sizes: Array.isArray(req.body?.sizes) ? req.body.sizes : undefined,
    pricingTiers: Array.isArray(req.body?.pricingTiers) ? req.body.pricingTiers : [],
    primaryImage: req.body?.primaryImage || req.body?.image || '',
    gallery: Array.isArray(req.body?.gallery)
      ? req.body.gallery
      : req.body?.image || req.body?.primaryImage
        ? [req.body?.primaryImage || req.body?.image]
        : [],
    videoUrl: req.body?.videoUrl || '',
    specifications: Array.isArray(req.body?.specifications) ? req.body.specifications : [],
    customizationOptions: Array.isArray(req.body?.customizationOptions) ? req.body.customizationOptions : [],
    isFeatured: Boolean(req.body?.isFeatured),
    status: req.body?.status || 'published',
    sortOrder: Number(req.body?.sortOrder) || 0,
    seo: req.body?.seo || {},
  });

  await syncEmbeddedCategoryProduct(product);
  await logActivity({ req, action: 'create', module: 'products', targetId: product._id, targetLabel: product.name });

  return created(res, { product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const key = String(req.params.id || '').trim();
  const isObjId = /^[a-f\d]{24}$/i.test(key);
  const product = await Product.findOne({
    deletedAt: null,
    $or: [...(isObjId ? [{ _id: key }] : []), { legacyId: key }, { slug: key }],
  });

  if (!product) return fail(res, 404, 'Product not found', 'NOT_FOUND');

  const fields = [
    'name',
    'sku',
    'shortDescription',
    'description',
    'fabricSpec',
    'gsmWeight',
    'moq',
    'leadTimeDays',
    'printingMethods',
    'sizes',
    'pricingTiers',
    'primaryImage',
    'gallery',
    'videoUrl',
    'specifications',
    'customizationOptions',
    'isFeatured',
    'status',
    'sortOrder',
    'seo',
  ];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) product[f] = req.body[f];
  });
  if (req.body.image !== undefined && req.body.primaryImage === undefined) {
    product.primaryImage = req.body.image;
  }
  if (req.body.categorySlug) {
    const newCatSlug = String(req.body.categorySlug).toLowerCase();
    const cat = await Category.findOne({ slug: newCatSlug }).lean();
    product.categorySlug = newCatSlug;
    product.categoryId = cat?._id || null;
  }

  await product.save();
  await syncEmbeddedCategoryProduct(product);
  await logActivity({ req, action: 'update', module: 'products', targetId: product._id, targetLabel: product.name });
  return ok(res, { product }, 'Product updated');
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const key = String(req.params.id || '').trim();
  const isObjId = /^[a-f\d]{24}$/i.test(key);
  const product = await Product.findOne({
    deletedAt: null,
    $or: [...(isObjId ? [{ _id: key }] : []), { legacyId: key }, { slug: key }],
  });

  if (!product) return fail(res, 404, 'Product not found', 'NOT_FOUND');

  product.deletedAt = new Date();
  product.status = 'archived';
  await product.save();
  await syncEmbeddedCategoryProduct(product);
  await logActivity({ req, action: 'delete', module: 'products', targetId: product._id, targetLabel: product.name });
  return ok(res, {}, 'Product deleted safely');
});

export const bulkUpdateProducts = asyncHandler(async (req, res) => {
  const { ids = [], action, status } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) {
    return fail(res, 400, 'Select at least one product ID', 'VALIDATION_ERROR');
  }

  if (action === 'delete') {
    await Product.updateMany({ _id: { $in: ids } }, { $set: { deletedAt: new Date(), status: 'archived' } });
  } else if (action === 'status' && ['published', 'draft', 'archived'].includes(status)) {
    await Product.updateMany({ _id: { $in: ids } }, { $set: { status } });
  } else if (action === 'feature') {
    await Product.updateMany({ _id: { $in: ids } }, { $set: { isFeatured: true } });
  } else {
    return fail(res, 400, 'Unsupported bulk action', 'VALIDATION_ERROR');
  }

  await logActivity({ req, action: `bulk_${action}`, module: 'products', targetLabel: `${ids.length} products` });
  return ok(res, { affected: ids.length }, 'Bulk product action applied');
});

export const exportProductsCsv = asyncHandler(async (_req, res) => {
  const items = await Product.find({ deletedAt: null }).sort({ categorySlug: 1, sortOrder: 1 }).lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['ID', 'SKU', 'Category', 'Name', 'Status', 'Featured', 'MOQ', 'Lead Time', 'Primary Image'].map(esc).join(','),
    ...items.map((p) =>
      [p._id, p.sku, p.categorySlug, p.name, p.status, p.isFeatured, p.moq, p.leadTimeDays, p.primaryImage]
        .map(esc)
        .join(','),
    ),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="zarko-products.csv"');
  return res.send(rows.join('\n'));
});
