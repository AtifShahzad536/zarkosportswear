import { NavigationMenu } from './NavigationMenu.model.js';
import { asyncHandler, fail, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const listPublicMenus = asyncHandler(async (_req, res) => {
  const menus = await NavigationMenu.find({ isActive: true }).lean();
  const byLocation = {};
  menus.forEach((m) => {
    byLocation[m.location] = (m.items || [])
      .filter((item) => item.isVisible !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  });
  return ok(res, { menus, byLocation });
});

export const listAdminMenus = asyncHandler(async (_req, res) => {
  const menus = await NavigationMenu.find({}).sort({ location: 1 }).lean();
  return ok(res, { menus });
});

export const updateAdminMenu = asyncHandler(async (req, res) => {
  const location = String(req.params.location || '').trim();
  const menu = await NavigationMenu.findOne({ location });
  if (!menu) return fail(res, 404, 'Navigation menu location not found', 'NOT_FOUND');

  if (req.body.title !== undefined) menu.title = String(req.body.title).trim();
  if (req.body.isActive !== undefined) menu.isActive = Boolean(req.body.isActive);
  if (Array.isArray(req.body.items)) {
    menu.items = req.body.items.map((item, idx) => ({
      id: item.id || `nav-${idx + 1}`,
      label: String(item.label || '').trim(),
      url: String(item.url || '/').trim(),
      target: item.target === '_blank' ? '_blank' : '_self',
      badge: String(item.badge || ''),
      icon: String(item.icon || ''),
      isVisible: item.isVisible !== false,
      sortOrder: item.sortOrder ?? idx + 1,
      children: Array.isArray(item.children) ? item.children : [],
    }));
  }

  await menu.save();
  await logActivity({ req, action: 'update', module: 'navigation', targetId: menu._id, targetLabel: menu.location });
  return ok(res, { menu }, 'Navigation menu updated');
});
