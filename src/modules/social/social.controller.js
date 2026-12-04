import { SocialLink } from './SocialLink.model.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const listPublicSocialLinks = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.placement) {
    filter.$or = [{ placement: 'all' }, { placement: String(req.query.placement) }];
  }
  const links = await SocialLink.find(filter).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return ok(res, { links });
});

export const trackSocialClick = asyncHandler(async (req, res) => {
  const link = await SocialLink.findByIdAndUpdate(
    req.params.id,
    { $inc: { clicksCount: 1 } },
    { new: true },
  ).lean();
  if (!link) return fail(res, 404, 'Social link not found', 'NOT_FOUND');
  return ok(res, { clicksCount: link.clicksCount });
});

export const listAdminSocialLinks = asyncHandler(async (_req, res) => {
  const links = await SocialLink.find({}).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return ok(res, { links });
});

export const createSocialLink = asyncHandler(async (req, res) => {
  const count = await SocialLink.countDocuments();
  const link = await SocialLink.create({
    platform: req.body?.platform || 'custom',
    label: String(req.body?.label || '').trim(),
    handle: String(req.body?.handle || '').trim(),
    url: String(req.body?.url || '').trim(),
    icon: String(req.body?.icon || req.body?.platform || 'custom').trim(),
    placement: req.body?.placement || 'all',
    openInNewTab: req.body?.openInNewTab !== false,
    isActive: req.body?.isActive !== false,
    sortOrder: req.body?.sortOrder ?? count + 1,
  });

  await logActivity({ req, action: 'create', module: 'social', targetId: link._id, targetLabel: link.label });
  return created(res, { link });
});

export const updateSocialLink = asyncHandler(async (req, res) => {
  const link = await SocialLink.findById(req.params.id);
  if (!link) return fail(res, 404, 'Social link not found', 'NOT_FOUND');

  const fields = ['platform', 'label', 'handle', 'url', 'icon', 'placement', 'openInNewTab', 'isActive', 'sortOrder'];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) link[f] = req.body[f];
  });
  await link.save();
  await logActivity({ req, action: 'update', module: 'social', targetId: link._id, targetLabel: link.label });
  return ok(res, { link }, 'Social link updated');
});

export const deleteSocialLink = asyncHandler(async (req, res) => {
  const link = await SocialLink.findByIdAndDelete(req.params.id);
  if (!link) return fail(res, 404, 'Social link not found', 'NOT_FOUND');
  await logActivity({ req, action: 'delete', module: 'social', targetId: link._id, targetLabel: link.label });
  return ok(res, {}, 'Social link deleted');
});
