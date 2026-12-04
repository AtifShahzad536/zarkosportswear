import { Redirect } from './Redirect.model.js';
import { Page } from '../pages/Page.model.js';
import { Product } from '../products/Product.model.js';
import { Category } from '../categories/Category.model.js';
import { Blog } from '../blogs/Blog.model.js';
import { WebsiteSetting } from '../settings/WebsiteSetting.model.js';
import { config } from '../../config/env.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const listRedirects = asyncHandler(async (_req, res) => {
  const redirects = await Redirect.find({}).sort({ createdAt: -1 }).lean();
  return ok(res, { redirects });
});

export const resolvePublicRedirect = asyncHandler(async (req, res) => {
  const rawPath = String(req.query.path || '').trim().toLowerCase();
  if (!rawPath) return ok(res, { match: null });
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const match = await Redirect.findOneAndUpdate(
    { fromPath: normalized, isActive: true },
    { $inc: { hitsCount: 1 } },
    { new: true },
  ).lean();
  return ok(res, { match });
});

export const createRedirect = asyncHandler(async (req, res) => {
  let fromPath = String(req.body?.fromPath || '').trim().toLowerCase();
  const toPath = String(req.body?.toPath || '').trim();
  if (!fromPath || !toPath) return fail(res, 400, 'fromPath and toPath are required', 'VALIDATION_ERROR');
  if (!fromPath.startsWith('/')) fromPath = `/${fromPath}`;

  const redirect = await Redirect.create({
    fromPath,
    toPath,
    statusCode: Number(req.body?.statusCode) === 302 ? 302 : 301,
    isActive: req.body?.isActive !== false,
    note: String(req.body?.note || ''),
  });

  await logActivity({ req, action: 'create', module: 'seo', targetId: redirect._id, targetLabel: `${fromPath} -> ${toPath}` });
  return created(res, { redirect });
});

export const updateRedirect = asyncHandler(async (req, res) => {
  const redirect = await Redirect.findById(req.params.id);
  if (!redirect) return fail(res, 404, 'Redirect not found', 'NOT_FOUND');

  if (req.body.fromPath !== undefined) {
    const p = String(req.body.fromPath).trim().toLowerCase();
    redirect.fromPath = p.startsWith('/') ? p : `/${p}`;
  }
  if (req.body.toPath !== undefined) redirect.toPath = String(req.body.toPath).trim();
  if (req.body.statusCode !== undefined) redirect.statusCode = Number(req.body.statusCode) === 302 ? 302 : 301;
  if (req.body.isActive !== undefined) redirect.isActive = Boolean(req.body.isActive);
  if (req.body.note !== undefined) redirect.note = String(req.body.note);

  await redirect.save();
  await logActivity({ req, action: 'update', module: 'seo', targetId: redirect._id, targetLabel: redirect.fromPath });
  return ok(res, { redirect }, 'Redirect updated');
});

export const deleteRedirect = asyncHandler(async (req, res) => {
  const redirect = await Redirect.findByIdAndDelete(req.params.id);
  if (!redirect) return fail(res, 404, 'Redirect not found', 'NOT_FOUND');
  await logActivity({ req, action: 'delete', module: 'seo', targetId: redirect._id, targetLabel: redirect.fromPath });
  return ok(res, {}, 'Redirect removed');
});

export const getSeoAuditSummary = asyncHandler(async (_req, res) => {
  const [pages, products, categories, blogs, redirects] = await Promise.all([
    Page.find({ deletedAt: null }).select('title slug status seo showInSitemap').lean(),
    Product.find({ deletedAt: null }).select('name slug seo status').lean(),
    Category.find({ deletedAt: null }).select('name slug seo status').lean(),
    Blog.find({ deletedAt: null }).select('title slug seo status').lean(),
    Redirect.countDocuments({ isActive: true }),
  ]);

  const missingSeo = {
    pages: pages.filter((p) => !p.seo?.metaTitle || !p.seo?.metaDescription).length,
    categories: categories.filter((c) => !c.seo?.metaTitle || !c.seo?.metaDescription).length,
    products: products.filter((p) => !p.seo?.metaTitle || !p.seo?.metaDescription).length,
    blogs: blogs.filter((b) => !b.seo?.metaTitle || !b.seo?.metaDescription).length,
  };

  return ok(res, { pages, categories, products: products.slice(0, 100), blogs, activeRedirects: redirects, missingSeo });
});

export const getSitemapXml = asyncHandler(async (_req, res) => {
  const baseUrl = String(config.frontendUrl || 'https://zarkowear.com').replace(/\/+$/, '');
  const [pages, categories, blogs] = await Promise.all([
    Page.find({ deletedAt: null, status: 'published', showInSitemap: { $ne: false } }).select('slug updatedAt').lean(),
    Category.find({ deletedAt: null, status: { $ne: 'draft' } }).select('slug updatedAt').lean(),
    Blog.find({ deletedAt: null, status: 'published' }).select('slug updatedAt').lean(),
  ]);

  const urls = [];
  pages.forEach((p) => {
    const loc = p.slug === 'home' ? `${baseUrl}/` : `${baseUrl}/${p.slug}`;
    urls.push({ loc, lastmod: (p.updatedAt || new Date()).toISOString() });
  });
  categories.forEach((c) => {
    urls.push({ loc: `${baseUrl}/${c.slug}`, lastmod: (c.updatedAt || new Date()).toISOString() });
  });
  blogs.forEach((b) => {
    urls.push({ loc: `${baseUrl}/blogs/${b.slug}`, lastmod: (b.updatedAt || new Date()).toISOString() });
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`)
    .join('\n')}\n</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.send(xml);
});

export const getRobotsTxt = asyncHandler(async (_req, res) => {
  const settings = await WebsiteSetting.findOne({ key: 'global' }).lean();
  const txt =
    settings?.seoDefaults?.robotsTxt ||
    `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${String(config.frontendUrl).replace(/\/+$/, '')}/sitemap.xml`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  return res.send(txt);
});
