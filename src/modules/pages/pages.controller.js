import { Page } from './Page.model.js';
import { PageSection } from './PageSection.model.js';
import { PageRevision } from './PageRevision.model.js';
import { Notification } from '../notifications/Notification.model.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { slugify } from '../../utils/slugify.js';
import { sanitizeHtml } from '../../utils/sanitize.js';
import { logActivity } from '../audit/audit.service.js';

async function recordRevision(page, user, note = 'Saved revision') {
  const [sections, lastRev] = await Promise.all([
    PageSection.find({ pageId: page._id, deletedAt: null }).sort({ sortOrder: 1 }).lean(),
    PageRevision.findOne({ pageId: page._id }).sort({ versionNumber: -1 }).lean(),
  ]);
  const nextVersion = (lastRev?.versionNumber || 0) + 1;
  return PageRevision.create({
    pageId: page._id,
    versionNumber: nextVersion,
    note,
    snapshot: {
      title: page.title,
      status: page.status,
      seo: page.seo,
      sections,
    },
    createdBy: user?.id || null,
    createdByEmail: user?.email || 'system',
  });
}

export const getPublicPageBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || 'home').toLowerCase();
  const preview = req.query.preview === 'true';

  const filter = { slug, deletedAt: null };
  if (!preview) {
    filter.$or = [
      { status: 'published' },
      { status: 'scheduled', scheduledFor: { $lte: new Date() } },
    ];
  }

  const page = await Page.findOne(filter).lean();
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');

  const secFilter = { pageId: page._id, deletedAt: null };
  if (!preview) {
    secFilter.isVisible = true;
    secFilter.status = 'published';
  }
  const sections = await PageSection.find(secFilter).sort({ sortOrder: 1 }).lean();

  return ok(res, { page, sections });
});

export const listAdminPages = asyncHandler(async (_req, res) => {
  const pages = await Page.find({ deletedAt: null }).sort({ isSystemPage: -1, createdAt: 1 }).lean();
  const counts = await PageSection.aggregate([
    { $match: { deletedAt: null } },
    { $group: { _id: '$pageId', sectionCount: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.sectionCount]));
  const items = pages.map((p) => ({ ...p, sectionCount: map.get(String(p._id)) || 0 }));
  return ok(res, { items });
});

export const getAdminPageDetail = asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: req.params.id, deletedAt: null }).lean();
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');

  const [sections, revisions] = await Promise.all([
    PageSection.find({ pageId: page._id, deletedAt: null }).sort({ sortOrder: 1 }).lean(),
    PageRevision.find({ pageId: page._id }).sort({ versionNumber: -1 }).limit(15).lean(),
  ]);
  return ok(res, { page, sections, revisions });
});

export const createPage = asyncHandler(async (req, res) => {
  const title = String(req.body?.title || '').trim();
  const slug = slugify(req.body?.slug || title);
  if (!title || !slug) return fail(res, 400, 'Page title and slug are required', 'VALIDATION_ERROR');

  const existing = await Page.findOne({ slug, deletedAt: null });
  if (existing) return fail(res, 409, 'A page with this slug already exists', 'DUPLICATE_KEY');

  const page = await Page.create({
    title,
    slug,
    template: req.body?.template || 'content',
    status: req.body?.status || 'draft',
    publishedAt: req.body?.status === 'published' ? new Date() : null,
    scheduledFor: req.body?.scheduledFor || null,
    showInSitemap: req.body?.showInSitemap ?? true,
    seo: req.body?.seo || {},
    createdBy: req.user?.id || null,
    updatedBy: req.user?.id || null,
  });

  await recordRevision(page, req.user, 'Initial creation');
  await logActivity({ req, action: 'create', module: 'pages', targetId: page._id, targetLabel: page.title });
  return created(res, { page });
});

export const updatePage = asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: req.params.id, deletedAt: null });
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');

  if (req.body.title !== undefined) page.title = String(req.body.title).trim();
  if (req.body.slug && !page.isSystemPage) page.slug = slugify(req.body.slug);
  if (req.body.template !== undefined) page.template = req.body.template;
  if (req.body.status !== undefined) {
    page.status = req.body.status;
    if (req.body.status === 'published' && !page.publishedAt) page.publishedAt = new Date();
  }
  if (req.body.scheduledFor !== undefined) page.scheduledFor = req.body.scheduledFor;
  if (req.body.showInSitemap !== undefined) page.showInSitemap = Boolean(req.body.showInSitemap);
  if (req.body.seo !== undefined) page.seo = { ...page.seo?.toObject?.(), ...req.body.seo };
  page.updatedBy = req.user?.id || null;

  await page.save();
  await recordRevision(page, req.user, req.body?.revisionNote || 'Updated page details');
  if (page.status === 'published') {
    await Notification.create({
      title: `Page published: ${page.title}`,
      message: `/${page.slug} was updated and published by ${req.user?.email || 'Admin'}.`,
      type: 'publish',
      link: `/admin/pages/${page._id}`,
    });
  }
  await logActivity({ req, action: 'update', module: 'pages', targetId: page._id, targetLabel: page.title });
  return ok(res, { page }, 'Page updated');
});

export const deletePage = asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: req.params.id, deletedAt: null });
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');
  if (page.isSystemPage) {
    return fail(res, 400, 'System pages cannot be deleted; you can unpublish or edit sections instead.', 'FORBIDDEN');
  }
  page.deletedAt = new Date();
  page.status = 'archived';
  await page.save();
  await logActivity({ req, action: 'delete', module: 'pages', targetId: page._id, targetLabel: page.title });
  return ok(res, {}, 'Page removed');
});

export const addOrUpdateSection = asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: req.params.pageId, deletedAt: null });
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');

  const bodyHtml = req.body?.body ? sanitizeHtml(req.body.body) : '';
  let section;

  if (req.params.sectionId) {
    section = await PageSection.findOne({ _id: req.params.sectionId, pageId: page._id, deletedAt: null });
    if (!section) return fail(res, 404, 'Section not found', 'NOT_FOUND');
    const fields = [
      'sectionKey',
      'sectionType',
      'badge',
      'title',
      'subtitle',
      'ctaLabel',
      'ctaUrl',
      'secondaryCtaLabel',
      'secondaryCtaUrl',
      'mediaUrls',
      'items',
      'settings',
      'layoutVariant',
      'sortOrder',
      'isVisible',
      'status',
    ];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) section[f] = req.body[f];
    });
    if (req.body.body !== undefined) section.body = bodyHtml;
    await section.save();
  } else {
    const count = await PageSection.countDocuments({ pageId: page._id, deletedAt: null });
    const sectionKey = slugify(req.body?.sectionKey || `${req.body?.sectionType || 'section'}-${count + 1}`).replace(/-/g, '_');
    section = await PageSection.create({
      pageId: page._id,
      pageSlug: page.slug,
      sectionKey,
      sectionType: req.body?.sectionType || 'custom_banner',
      badge: req.body?.badge || '',
      title: req.body?.title || '',
      subtitle: req.body?.subtitle || '',
      body: bodyHtml,
      ctaLabel: req.body?.ctaLabel || '',
      ctaUrl: req.body?.ctaUrl || '',
      secondaryCtaLabel: req.body?.secondaryCtaLabel || '',
      secondaryCtaUrl: req.body?.secondaryCtaUrl || '',
      mediaUrls: Array.isArray(req.body?.mediaUrls) ? req.body.mediaUrls : [],
      items: Array.isArray(req.body?.items) ? req.body.items : [],
      settings: req.body?.settings || {},
      layoutVariant: req.body?.layoutVariant || 'default',
      sortOrder: req.body?.sortOrder ?? count + 1,
      isVisible: req.body?.isVisible ?? true,
      status: req.body?.status || 'published',
    });
  }

  await recordRevision(page, req.user, `Section ${section.sectionKey} updated`);
  await logActivity({ req, action: 'save_section', module: 'pages', targetId: section._id, targetLabel: `${page.slug}/${section.sectionKey}` });
  return ok(res, { section }, 'Section saved');
});

export const reorderSections = asyncHandler(async (req, res) => {
  const { orderedIds = [] } = req.body || {};
  if (!Array.isArray(orderedIds) || !orderedIds.length) {
    return fail(res, 400, 'orderedIds array is required', 'VALIDATION_ERROR');
  }

  const bulkOps = orderedIds.map((id, index) => ({
    updateOne: {
      filter: { _id: id, pageId: req.params.pageId },
      update: { $set: { sortOrder: index + 1 } },
    },
  }));
  await PageSection.bulkWrite(bulkOps);

  await logActivity({ req, action: 'reorder_sections', module: 'pages', targetId: req.params.pageId });
  return ok(res, {}, 'Section order updated');
});

export const deleteSection = asyncHandler(async (req, res) => {
  const section = await PageSection.findOne({ _id: req.params.sectionId, pageId: req.params.pageId, deletedAt: null });
  if (!section) return fail(res, 404, 'Section not found', 'NOT_FOUND');

  section.deletedAt = new Date();
  await section.save();
  await logActivity({ req, action: 'delete_section', module: 'pages', targetId: section._id, targetLabel: section.sectionKey });
  return ok(res, {}, 'Section removed');
});

export const restorePageRevision = asyncHandler(async (req, res) => {
  const rev = await PageRevision.findOne({ _id: req.params.revisionId, pageId: req.params.pageId }).lean();
  if (!rev) return fail(res, 404, 'Revision not found', 'NOT_FOUND');

  const page = await Page.findById(req.params.pageId);
  if (!page) return fail(res, 404, 'Page not found', 'NOT_FOUND');

  page.title = rev.snapshot.title || page.title;
  page.seo = rev.snapshot.seo || page.seo;
  await page.save();

  const restoredSections = Array.isArray(rev.snapshot.sections) ? rev.snapshot.sections : [];
  for (const s of restoredSections) {
    if (!s._id) continue;
    await PageSection.updateOne(
      { _id: s._id },
      {
        $set: {
          title: s.title,
          subtitle: s.subtitle,
          badge: s.badge,
          body: s.body,
          ctaLabel: s.ctaLabel,
          ctaUrl: s.ctaUrl,
          mediaUrls: s.mediaUrls,
          items: s.items,
          settings: s.settings,
          sortOrder: s.sortOrder,
          isVisible: s.isVisible,
          deletedAt: null,
        },
      },
    );
  }

  await recordRevision(page, req.user, `Restored v${rev.versionNumber}`);
  await logActivity({ req, action: 'restore_revision', module: 'pages', targetId: page._id, targetLabel: `v${rev.versionNumber}` });
  return ok(res, { page }, `Restored version ${rev.versionNumber}`);
});
