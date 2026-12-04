import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { adminWriteRateLimiter, authRateLimiter } from '../middleware/rateLimit.js';
import { upload } from '../middleware/upload.js';

import { forgotPassword, login, logout, me, resetPassword, updateProfile } from '../modules/auth/auth.controller.js';
import { getAnalyticsOverview, getDashboardSummary } from '../modules/analytics/analytics.controller.js';
import {
  addOrUpdateSection,
  createPage,
  deletePage,
  deleteSection,
  getAdminPageDetail,
  listAdminPages,
  reorderSections,
  restorePageRevision,
  updatePage,
} from '../modules/pages/pages.controller.js';
import { listAdminMenus, updateAdminMenu } from '../modules/navigation/navigation.controller.js';
import {
  createCategory,
  deleteCategory,
  listAdminCategories,
  updateCategory,
} from '../modules/categories/categories.controller.js';
import {
  bulkUpdateProducts,
  createProduct,
  deleteProduct,
  exportProductsCsv,
  listAdminProducts,
  updateProduct,
} from '../modules/products/products.controller.js';
import {
  addInquiryNote,
  deleteAdminInquiry,
  exportInquiriesCsv,
  getAdminInquiryDetail,
  listAdminInquiries,
  updateAdminInquiry,
} from '../modules/inquiries/inquiries.controller.js';
import {
  checkMediaUsage,
  deleteMedia,
  getCloudinarySignature,
  listMedia,
  registerDirectUpload,
  updateMedia,
  uploadMedia,
} from '../modules/media/media.controller.js';
import {
  createSocialLink,
  deleteSocialLink,
  listAdminSocialLinks,
  updateSocialLink,
} from '../modules/social/social.controller.js';
import {
  createRedirect,
  deleteRedirect,
  getSeoAuditSummary,
  listRedirects,
  updateRedirect,
} from '../modules/seo/seo.controller.js';
import {
  getAdminHomeSettings,
  getWebsiteSettings,
  updateAdminHomeSettings,
  updateWebsiteSettings,
} from '../modules/settings/settings.controller.js';
import {
  createBlog,
  deleteBlog,
  listAdminBlogs,
  updateBlog,
  upsertBlogCategory,
} from '../modules/blogs/blogs.controller.js';
import {
  createUser,
  deleteUser,
  listRolesAndPermissions,
  listUsers,
  updateUser,
  upsertRole,
} from '../modules/users/users.controller.js';
import { listActivityLogs } from '../modules/audit/audit.controller.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../modules/notifications/notifications.controller.js';
import { downloadBackup, listBackups, triggerBackup } from '../modules/backup/backup.controller.js';
import {
  createBuilderLogo,
  createBuilderModel,
  createBuilderPattern,
  deleteBuilderLogo,
  deleteBuilderModel,
  deleteBuilderPattern,
  listBuilderAssets,
} from '../modules/builder/builder.controller.js';

const router = Router();

// Public Auth Routes
router.post('/auth/login', authRateLimiter, login);
router.post('/auth/forgot-password', authRateLimiter, forgotPassword);
router.post('/auth/reset-password', authRateLimiter, resetPassword);

// Authenticated Routes
router.use(requireAuth, adminWriteRateLimiter);

router.get('/auth/me', me);
router.post('/auth/logout', logout);
router.put('/auth/profile', updateProfile);

// Dashboard & Reports
router.get('/dashboard/summary', requirePermission('dashboard.view'), getDashboardSummary);
router.get('/analytics/overview', requirePermission('reports.view', 'dashboard.view'), getAnalyticsOverview);

// Pages & Section Builder
router.get('/pages', requirePermission('pages.read'), listAdminPages);
router.post('/pages', requirePermission('pages.write'), createPage);
router.get('/pages/:id', requirePermission('pages.read'), getAdminPageDetail);
router.put('/pages/:id', requirePermission('pages.write'), updatePage);
router.delete('/pages/:id', requirePermission('pages.write'), deletePage);
router.post('/pages/:pageId/sections', requirePermission('pages.write'), addOrUpdateSection);
router.put('/pages/:pageId/sections/reorder', requirePermission('pages.write'), reorderSections);
router.put('/pages/:pageId/sections/:sectionId', requirePermission('pages.write'), addOrUpdateSection);
router.delete('/pages/:pageId/sections/:sectionId', requirePermission('pages.write'), deleteSection);
router.post('/pages/:pageId/revisions/:revisionId/restore', requirePermission('pages.write'), restorePageRevision);

// Navigation Menus
router.get('/navigation', requirePermission('pages.read', 'navigation.write'), listAdminMenus);
router.put('/navigation/:location', requirePermission('navigation.write'), updateAdminMenu);

// Categories & Products
router.get('/categories', requirePermission('products.read'), listAdminCategories);
router.post('/categories', requirePermission('products.write'), createCategory);
router.put('/categories/:id', requirePermission('products.write'), updateCategory);
router.delete('/categories/:id', requirePermission('products.write'), deleteCategory);

router.get('/products', requirePermission('products.read'), listAdminProducts);
router.get('/products/export/csv', requirePermission('products.read', 'reports.view'), exportProductsCsv);
router.post('/products', requirePermission('products.write'), createProduct);
router.post('/products/bulk', requirePermission('products.write'), bulkUpdateProducts);
router.put('/products/:id', requirePermission('products.write'), updateProduct);
router.delete('/products/:id', requirePermission('products.write'), deleteProduct);

// 3D Builder Assets
router.get('/builder', requirePermission('products.read'), listBuilderAssets);
router.post('/builder/models', requirePermission('products.write'), createBuilderModel);
router.delete('/builder/models/:id', requirePermission('products.write'), deleteBuilderModel);
router.post('/builder/patterns', requirePermission('products.write'), createBuilderPattern);
router.delete('/builder/patterns/:id', requirePermission('products.write'), deleteBuilderPattern);
router.post('/builder/logos', requirePermission('products.write'), createBuilderLogo);
router.delete('/builder/logos/:id', requirePermission('products.write'), deleteBuilderLogo);

// Inquiries CRM
router.get('/inquiries', requirePermission('inquiries.read'), listAdminInquiries);
router.get('/inquiries/export/csv', requirePermission('inquiries.read', 'reports.view'), exportInquiriesCsv);
router.get('/inquiries/:id', requirePermission('inquiries.read'), getAdminInquiryDetail);
router.put('/inquiries/:id', requirePermission('inquiries.write'), updateAdminInquiry);
router.post('/inquiries/:id/notes', requirePermission('inquiries.write'), addInquiryNote);
router.delete('/inquiries/:id', requirePermission('inquiries.write'), deleteAdminInquiry);

// Media Hub (Cloudinary)
router.get('/media', requirePermission('media.read'), listMedia);
router.get('/media/signature', requirePermission('media.write'), getCloudinarySignature);
router.post('/media/upload', requirePermission('media.write'), upload.array('files', 12), uploadMedia);
router.post('/media/register', requirePermission('media.write'), registerDirectUpload);
router.get('/media/:id/usage', requirePermission('media.read'), checkMediaUsage);
router.put('/media/:id', requirePermission('media.write'), updateMedia);
router.delete('/media/:id', requirePermission('media.delete'), deleteMedia);

// Social Links
router.get('/social-links', requirePermission('dashboard.view'), listAdminSocialLinks);
router.post('/social-links', requirePermission('social.write'), createSocialLink);
router.put('/social-links/:id', requirePermission('social.write'), updateSocialLink);
router.delete('/social-links/:id', requirePermission('social.write'), deleteSocialLink);

// SEO & Redirects
router.get('/seo/audit', requirePermission('seo.write', 'pages.read'), getSeoAuditSummary);
router.get('/redirects', requirePermission('seo.write', 'pages.read'), listRedirects);
router.post('/redirects', requirePermission('seo.write'), createRedirect);
router.put('/redirects/:id', requirePermission('seo.write'), updateRedirect);
router.delete('/redirects/:id', requirePermission('seo.write'), deleteRedirect);

// Global & Home Settings
router.get('/settings', requirePermission('dashboard.view'), getWebsiteSettings);
router.put('/settings', requirePermission('settings.write'), updateWebsiteSettings);
router.get('/home-settings', requirePermission('dashboard.view'), getAdminHomeSettings);
router.put('/home-settings', requirePermission('settings.write', 'pages.write'), updateAdminHomeSettings);

// Blogs & Categories
router.get('/blogs', requirePermission('pages.read', 'blogs.write'), listAdminBlogs);
router.post('/blogs', requirePermission('blogs.write'), createBlog);
router.put('/blogs/:id', requirePermission('blogs.write'), updateBlog);
router.delete('/blogs/:id', requirePermission('blogs.write'), deleteBlog);
router.post('/blog-categories', requirePermission('blogs.write'), upsertBlogCategory);

// Users, Roles & Permissions
router.get('/users', requirePermission('users.manage'), listUsers);
router.post('/users', requirePermission('users.manage'), createUser);
router.put('/users/:id', requirePermission('users.manage'), updateUser);
router.delete('/users/:id', requirePermission('users.manage'), deleteUser);
router.get('/roles', requirePermission('users.manage'), listRolesAndPermissions);
router.post('/roles', requirePermission('users.manage'), upsertRole);

// Activity Logs, Notifications & Backups
router.get('/activity-logs', requirePermission('audit.view'), listActivityLogs);
router.get('/notifications', requirePermission('dashboard.view'), listNotifications);
router.put('/notifications/read-all', requirePermission('dashboard.view'), markAllNotificationsRead);
router.put('/notifications/:id/read', requirePermission('dashboard.view'), markNotificationRead);
router.get('/backups', requirePermission('backup.manage'), listBackups);
router.post('/backups', requirePermission('backup.manage'), triggerBackup);
router.get('/backups/:id/download', requirePermission('backup.manage'), downloadBackup);

export default router;
