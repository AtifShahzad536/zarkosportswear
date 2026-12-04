import { Router } from 'express';
import { getPublicBootstrap, getPublicHomeLegacy } from '../modules/settings/settings.controller.js';
import { listPublicMenus } from '../modules/navigation/navigation.controller.js';
import { listPublicSocialLinks, trackSocialClick } from '../modules/social/social.controller.js';
import { getPublicPageBySlug } from '../modules/pages/pages.controller.js';
import { getPublicCategoryBySlug, listPublicCategories } from '../modules/categories/categories.controller.js';
import { getPublicProductByKey, listPublicProducts } from '../modules/products/products.controller.js';
import { getPublicBlogBySlug, listPublicBlogs } from '../modules/blogs/blogs.controller.js';
import { submitContactInquiry, submitCustomInquiry } from '../modules/inquiries/inquiries.controller.js';
import { getPublicBuilderBundle } from '../modules/builder/builder.controller.js';
import { resolvePublicRedirect } from '../modules/seo/seo.controller.js';
import { searchCatalog } from '../modules/search/search.controller.js';
import { chatWithAi } from '../modules/ai/ai.controller.js';
import { uploadInquiryAttachment } from '../middleware/upload.js';
import { aiRateLimiter, inquiryRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.get('/bootstrap', getPublicBootstrap);
router.get('/home', getPublicHomeLegacy);
router.get('/navigation', listPublicMenus);
router.get('/social-links', listPublicSocialLinks);
router.post('/social-links/:id/click', trackSocialClick);
router.get('/pages/:slug', getPublicPageBySlug);
router.get('/categories', listPublicCategories);
router.get('/categories/:slug', getPublicCategoryBySlug);
router.get('/products', listPublicProducts);
router.get('/products/:id', getPublicProductByKey);
router.get('/blogs', listPublicBlogs);
router.get('/blogs/:slug', getPublicBlogBySlug);
router.get('/builder', getPublicBuilderBundle);
router.get('/redirects/resolve', resolvePublicRedirect);
router.get('/search', searchCatalog);

router.post('/inquiries/contact', inquiryRateLimiter, uploadInquiryAttachment.single('file'), submitContactInquiry);
router.post('/inquiries/custom', inquiryRateLimiter, uploadInquiryAttachment.single('file'), submitCustomInquiry);
router.post('/ai/chat', aiRateLimiter, chatWithAi);

export default router;
