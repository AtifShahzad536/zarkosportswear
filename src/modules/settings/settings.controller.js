import { WebsiteSetting } from './WebsiteSetting.model.js';
import { HomeSettings } from './HomeSettings.model.js';
import { Page } from '../pages/Page.model.js';
import { PageSection } from '../pages/PageSection.model.js';
import { NavigationMenu } from '../navigation/NavigationMenu.model.js';
import { SocialLink } from '../social/SocialLink.model.js';
import { Category } from '../categories/Category.model.js';
import { asyncHandler, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const getPublicBootstrap = asyncHandler(async (_req, res) => {
  const [siteSettings, homeSettings, menus, socialLinks, homePage, categories] = await Promise.all([
    WebsiteSetting.findOne({ key: 'global' }).lean(),
    HomeSettings.findOne({ key: 'default' }).lean(),
    NavigationMenu.find({ isActive: true }).lean(),
    SocialLink.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    Page.findOne({ slug: 'home', deletedAt: null }).lean(),
    Category.find({ deletedAt: null, status: { $ne: 'draft' } })
      .select('slug name thumbnailUrl bannerUrl featured status sortOrder')
      .sort({ sortOrder: 1 })
      .lean(),
  ]);

  const sections = homePage
    ? await PageSection.find({ pageId: homePage._id, deletedAt: null, isVisible: true }).sort({ sortOrder: 1 }).lean()
    : [];

  const navigation = {};
  menus.forEach((m) => {
    navigation[m.location] = (m.items || [])
      .filter((item) => item.isVisible !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  });

  return ok(res, {
    siteSettings,
    homeSettings,
    navigation,
    socialLinks,
    homeSections: sections,
    categories,
  });
});

export const getPublicHomeLegacy = asyncHandler(async (_req, res) => {
  const settings = await HomeSettings.findOne({ key: 'default' }).lean();
  const s = settings || {};
  return res.json({
    heroImages: Array.isArray(s.heroImages) ? s.heroImages : [],
    categoryImages: Array.isArray(s.categoryImages) ? s.categoryImages : [],
    customBuilderEnabled: s.customBuilderEnabled !== false,
    splashEnabled: s.splashEnabled !== false,
    testimonials: Array.isArray(s.testimonials) ? s.testimonials : [],
    partners: Array.isArray(s.partners) ? s.partners : [],
    valueProps: Array.isArray(s.valueProps) ? s.valueProps : [],
    topSelling: Array.isArray(s.topSelling) ? s.topSelling : [],
    videos: Array.isArray(s.videos) ? s.videos : [],
    settings: s,
  });
});

export const getWebsiteSettings = asyncHandler(async (_req, res) => {
  let settings = await WebsiteSetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await WebsiteSetting.create({ key: 'global' });
  }
  return ok(res, { settings });
});

export const updateWebsiteSettings = asyncHandler(async (req, res) => {
  const existing = (await WebsiteSetting.findOne({ key: 'global' })) || new WebsiteSetting({ key: 'global' });
  const groups = ['company', 'branding', 'announcementBar', 'contactInfo', 'manufacturingInfo', 'footerConfig', 'seoDefaults', 'systemFeatures'];
  groups.forEach((group) => {
    if (req.body[group] && typeof req.body[group] === 'object') {
      existing[group] = { ...(existing[group]?.toObject?.() || existing[group] || {}), ...req.body[group] };
    }
  });
  await existing.save();

  await logActivity({ req, action: 'update', module: 'settings', targetId: existing._id, targetLabel: 'Global Website Settings' });
  return ok(res, { settings: existing }, 'Website settings saved');
});

export const getAdminHomeSettings = asyncHandler(async (req, res) => {
  let settings = await HomeSettings.findOne({ key: 'default' }).lean();
  if (!settings) settings = await HomeSettings.create({ key: 'default' });
  if (req.originalUrl.startsWith('/api/admin/home') && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ settings });
  }
  return ok(res, { settings });
});

export const updateAdminHomeSettings = asyncHandler(async (req, res) => {
  const existing = (await HomeSettings.findOne({ key: 'default' })) || new HomeSettings({ key: 'default' });
  const fields = ['customBuilderEnabled', 'splashEnabled', 'heroImages', 'categoryImages', 'testimonials', 'partners', 'valueProps', 'topSelling', 'videos'];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) existing[f] = req.body[f];
  });
  await existing.save();
  await logActivity({ req, action: 'update', module: 'home_settings', targetId: existing._id, targetLabel: 'Home Settings' });

  if (req.originalUrl.startsWith('/api/admin/home') && !req.originalUrl.startsWith('/api/v1')) {
    return res.json({ settings: existing });
  }
  return ok(res, { settings: existing }, 'Home settings saved');
});
