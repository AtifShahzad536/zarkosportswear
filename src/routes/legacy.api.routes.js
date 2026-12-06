import { Router } from 'express';
import { login, logout, me } from '../modules/auth/auth.controller.js';
import { requireAdmin } from '../middleware/auth.js';
import { authRateLimiter, inquiryRateLimiter } from '../middleware/rateLimit.js';
import { upload, uploadInquiryAttachment } from '../middleware/upload.js';
import {
  getPublicCategoryBySlug,
  listAdminCategories,
  listPublicCategories,
} from '../modules/categories/categories.controller.js';
import { createProduct, deleteProduct, getPublicProductByKey, updateProduct } from '../modules/products/products.controller.js';
import { getAdminHomeSettings, getPublicHomeLegacy, updateAdminHomeSettings } from '../modules/settings/settings.controller.js';
import { submitContactInquiry, submitCustomInquiry } from '../modules/inquiries/inquiries.controller.js';
import { createBlog, deleteBlog, getPublicBlogBySlug, listAdminBlogs, listPublicBlogs, updateBlog } from '../modules/blogs/blogs.controller.js';
import { listMedia, uploadMedia } from '../modules/media/media.controller.js';
import { chatWithAi } from '../modules/ai/ai.controller.js';
import { getLegacyBuilderConfig, getPublicBuilderBundle } from '../modules/builder/builder.controller.js';

const router = Router();

// Backward-compatible Auth
router.post('/auth/login', authRateLimiter, login);
router.get('/auth/me', requireAdmin, me);
router.post('/auth/logout', logout);

// Backward-compatible Public Storefront Routes (used by existing zarkowear api.js)
router.get('/categories', listPublicCategories);
router.get('/category/:slug', getPublicCategoryBySlug);
router.get('/product/:id', getPublicProductByKey);
router.get('/:slug/products', getPublicCategoryBySlug);
router.get('/home', getPublicHomeLegacy);
router.get('/home/settings', getPublicHomeLegacy);
router.get('/home/topSelling', getPublicHomeLegacy);
router.get('/blogs', listPublicBlogs);
router.get('/blogs/:slug', getPublicBlogBySlug);
router.get('/builder', getPublicBuilderBundle);
router.get('/builder/config', getLegacyBuilderConfig);

router.post('/inquiry/contact', inquiryRateLimiter, uploadInquiryAttachment.single('file'), submitContactInquiry);
router.post('/inquiry/custom', inquiryRateLimiter, uploadInquiryAttachment.single('file'), submitCustomInquiry);
router.post('/ai/chat', chatWithAi);

// Backward-compatible Admin Routes
router.get('/admin/home', requireAdmin, getAdminHomeSettings);
router.put('/admin/home', requireAdmin, updateAdminHomeSettings);
router.get('/admin/uploads', requireAdmin, listMedia);
router.post('/admin/upload', requireAdmin, upload.single('file'), uploadMedia);
router.get('/admin/categories', requireAdmin, listAdminCategories);
router.post('/admin/categories/:slug/products', requireAdmin, createProduct);
router.put('/admin/categories/:slug/products/:id', requireAdmin, updateProduct);
router.delete('/admin/categories/:slug/products/:id', requireAdmin, deleteProduct);
router.get('/admin/blogs', requireAdmin, listAdminBlogs);
router.post('/admin/blogs', requireAdmin, createBlog);
router.put('/admin/blogs/:id', requireAdmin, updateBlog);
router.delete('/admin/blogs/:id', requireAdmin, deleteBlog);

export default router;
