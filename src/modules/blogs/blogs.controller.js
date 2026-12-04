import { Blog } from './Blog.model.js';
import { BlogCategory } from './BlogCategory.model.js';
import { asyncHandler, created, fail, ok, parsePagination } from '../../utils/apiResponse.js';
import { escapeRegex, slugify } from '../../utils/slugify.js';
import { sanitizeHtml } from '../../utils/sanitize.js';
import { logActivity } from '../audit/audit.service.js';

export const listPublicBlogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = {
    deletedAt: null,
    $or: [
      { status: { $exists: false } },
      { status: 'published' },
      { status: 'scheduled', scheduledFor: { $lte: new Date() } },
    ],
  };

  if (req.query.category) filter.categoryName = String(req.query.category);
  if (req.query.tag) filter.tags = String(req.query.tag);
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$and = [{ $or: [{ title: rx }, { excerpt: rx }, { tags: rx }] }];
  }

  const [blogs, total] = await Promise.all([
    Blog.find(filter).sort({ featured: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    Blog.countDocuments(filter),
  ]);

  if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
    return res.json(blogs);
  }
  return ok(res, { blogs, items: blogs }, 'Published blogs', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const getPublicBlogBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const blog = await Blog.findOneAndUpdate(
    {
      slug,
      deletedAt: null,
      $or: [{ status: { $exists: false } }, { status: 'published' }, { status: 'scheduled', scheduledFor: { $lte: new Date() } }],
    },
    { $inc: { viewsCount: 1 } },
    { new: true },
  ).lean();

  if (!blog) return fail(res, 404, 'Blog post not found', 'NOT_FOUND');

  if (req.baseUrl === '/api' && !req.originalUrl.startsWith('/api/v1')) {
    return res.json(blog);
  }
  return ok(res, { blog });
});

export const listAdminBlogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const filter = { deletedAt: null };
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ title: rx }, { excerpt: rx }, { author: rx }, { tags: rx }];
  }

  const [blogs, total, categories] = await Promise.all([
    Blog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Blog.countDocuments(filter),
    BlogCategory.find({}).sort({ name: 1 }).lean(),
  ]);

  if (req.originalUrl.startsWith('/api/admin/blogs') && !req.originalUrl.startsWith('/api/v1')) {
    return res.json(blogs);
  }
  return ok(res, { blogs, items: blogs, categories }, 'Admin blogs', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const createBlog = asyncHandler(async (req, res) => {
  const title = String(req.body?.title || '').trim();
  const content = sanitizeHtml(req.body?.content || '');
  const excerpt = String(req.body?.excerpt || '').trim();
  if (!title || !content || !excerpt) {
    return fail(res, 400, 'Title, excerpt, and content are required', 'VALIDATION_ERROR');
  }

  const baseSlug = slugify(req.body?.slug || title);
  const exists = await Blog.exists({ slug: baseSlug });
  const slug = exists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags
    : typeof req.body?.tags === 'string'
      ? req.body.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

  const words = content.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  const readTimeMinutes = Math.max(1, Math.round(words / 200));

  const blog = await Blog.create({
    title,
    slug,
    content,
    excerpt,
    coverImage: String(req.body?.coverImage || ''),
    author: String(req.body?.author || req.user?.name || 'ZARKO Sportswear'),
    tags,
    categoryId: req.body?.categoryId || null,
    categoryName: req.body?.categoryName || 'Manufacturing & Gear',
    status: req.body?.status || 'published',
    featured: Boolean(req.body?.featured),
    readTimeMinutes,
    publishedAt: req.body?.status === 'draft' ? null : new Date(),
    scheduledFor: req.body?.scheduledFor || null,
    seo: req.body?.seo || {},
  });

  await logActivity({ req, action: 'create', module: 'blogs', targetId: blog._id, targetLabel: blog.title });
  if (req.originalUrl.startsWith('/api/admin/blogs') && !req.originalUrl.startsWith('/api/v1')) {
    return res.status(201).json(blog);
  }
  return created(res, { blog });
});

export const updateBlog = asyncHandler(async (req, res) => {
  const key = String(req.params.id || '').trim();
  const isObjId = /^[a-f\d]{24}$/i.test(key);
  const blog = await Blog.findOne({ deletedAt: null, ...(isObjId ? { _id: key } : { slug: key.toLowerCase() }) });
  if (!blog) return fail(res, 404, 'Blog post not found', 'NOT_FOUND');

  if (req.body.title !== undefined) blog.title = String(req.body.title).trim();
  if (req.body.slug !== undefined) blog.slug = slugify(req.body.slug);
  if (req.body.content !== undefined) blog.content = sanitizeHtml(req.body.content);
  if (req.body.excerpt !== undefined) blog.excerpt = String(req.body.excerpt).trim();
  if (req.body.coverImage !== undefined) blog.coverImage = String(req.body.coverImage);
  if (req.body.author !== undefined) blog.author = String(req.body.author);
  if (req.body.categoryName !== undefined) blog.categoryName = String(req.body.categoryName);
  if (req.body.categoryId !== undefined) blog.categoryId = req.body.categoryId || null;
  if (req.body.status !== undefined) {
    blog.status = req.body.status;
    if (req.body.status === 'published' && !blog.publishedAt) blog.publishedAt = new Date();
  }
  if (req.body.featured !== undefined) blog.featured = Boolean(req.body.featured);
  if (req.body.scheduledFor !== undefined) blog.scheduledFor = req.body.scheduledFor;
  if (req.body.seo !== undefined) blog.seo = { ...blog.seo?.toObject?.(), ...req.body.seo };
  if (req.body.tags !== undefined) {
    blog.tags = Array.isArray(req.body.tags)
      ? req.body.tags
      : String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean);
  }

  await blog.save();
  await logActivity({ req, action: 'update', module: 'blogs', targetId: blog._id, targetLabel: blog.title });
  if (req.originalUrl.startsWith('/api/admin/blogs') && !req.originalUrl.startsWith('/api/v1')) {
    return res.json(blog);
  }
  return ok(res, { blog }, 'Blog post updated');
});

export const deleteBlog = asyncHandler(async (req, res) => {
  const key = String(req.params.id || '').trim();
  const isObjId = /^[a-f\d]{24}$/i.test(key);
  const blog = await Blog.findOne({ deletedAt: null, ...(isObjId ? { _id: key } : { slug: key.toLowerCase() }) });
  if (!blog) return fail(res, 404, 'Blog post not found', 'NOT_FOUND');

  blog.deletedAt = new Date();
  await blog.save();
  await logActivity({ req, action: 'delete', module: 'blogs', targetId: blog._id, targetLabel: blog.title });
  return ok(res, {}, 'Blog post deleted cleanly');
});

export const upsertBlogCategory = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const slug = slugify(req.body?.slug || name);
  if (!name || !slug) return fail(res, 400, 'Category name is required', 'VALIDATION_ERROR');
  const category = await BlogCategory.findOneAndUpdate(
    { slug },
    { name, slug, description: String(req.body?.description || ''), isActive: req.body?.isActive !== false },
    { new: true, upsert: true },
  );
  return ok(res, { category });
});
