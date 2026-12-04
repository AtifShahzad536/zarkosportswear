import { Media } from './Media.model.js';
import { Category } from '../categories/Category.model.js';
import { Product } from '../products/Product.model.js';
import { Blog } from '../blogs/Blog.model.js';
import { PageSection } from '../pages/PageSection.model.js';
import { Page } from '../pages/Page.model.js';
import { HomeSettings } from '../settings/HomeSettings.model.js';
import { WebsiteSetting } from '../settings/WebsiteSetting.model.js';
import { BuilderModel } from '../builder/BuilderModel.model.js';
import { BuilderPattern } from '../builder/BuilderPattern.model.js';
import { BuilderLogo } from '../builder/BuilderLogo.model.js';
import {
  buildMediaVariants,
  deleteFromCloudinary,
  isCloudinaryConfigured,
  resolveResourceType,
  uploadToCloudinary,
} from '../../config/cloudinary.js';
import { escapeRegex } from '../../utils/slugify.js';
import fs from 'fs';

/**
 * Finds references to a media asset URL or publicId across all CMS entities.
 * Prevents accidental deletion of live assets.
 */
export async function findMediaReferences(asset) {
  const candidates = [asset.secureUrl, asset.optimizedUrl, asset.originalUrl, asset.publicId]
    .filter(Boolean)
    .map((v) => String(v));

  if (!candidates.length) return [];

  const patterns = candidates.map((v) => new RegExp(escapeRegex(v), 'i'));
  const references = [];

  const [products, categories, blogs, sections, pages, home, siteSettings, builderModels, builderPatterns, builderLogos] =
    await Promise.all([
      Product.find({
        deletedAt: null,
        $or: [{ primaryImage: { $in: patterns } }, { gallery: { $in: patterns } }, { videoUrl: { $in: patterns } }],
      })
        .select('_id name slug')
        .lean(),
      Category.find({
        deletedAt: null,
        $or: [
          { bannerUrl: { $in: patterns } },
          { thumbnailUrl: { $in: patterns } },
          { heroVideo: { $in: patterns } },
          { 'featured.image': { $in: patterns } },
          { 'products.image': { $in: patterns } },
        ],
      })
        .select('_id name slug')
        .lean(),
      Blog.find({
        deletedAt: null,
        $or: [{ coverImage: { $in: patterns } }, { content: { $in: patterns } }],
      })
        .select('_id title slug')
        .lean(),
      PageSection.find({
        deletedAt: null,
        $or: [{ mediaUrls: { $in: patterns } }, { body: { $in: patterns } }],
      })
        .select('_id pageSlug sectionKey title')
        .lean(),
      Page.find({ deletedAt: null, 'seo.ogImage': { $in: patterns } }).select('_id title slug').lean(),
      HomeSettings.findOne({
        $or: [
          { heroImages: { $in: patterns } },
          { 'categoryImages.image': { $in: patterns } },
          { 'topSelling.image': { $in: patterns } },
          { 'videos.url': { $in: patterns } },
          { 'videos.thumbnailUrl': { $in: patterns } },
          { 'testimonials.image': { $in: patterns } },
        ],
      })
        .select('_id key')
        .lean(),
      WebsiteSetting.findOne({
        $or: [
          { 'branding.logoUrl': { $in: patterns } },
          { 'branding.logoDarkUrl': { $in: patterns } },
          { 'branding.faviconUrl': { $in: patterns } },
          { 'branding.ogDefaultImage': { $in: patterns } },
        ],
      })
        .select('_id key')
        .lean(),
      BuilderModel.find({
        $or: [{ model_url: { $in: patterns } }, { thumbnail: { $in: patterns } }, { uv_view: { $in: patterns } }],
      })
        .select('_id name')
        .lean(),
      BuilderPattern.find({ image_path: { $in: patterns } }).select('_id name').lean(),
      BuilderLogo.find({ image_path: { $in: patterns } }).select('_id name').lean(),
    ]);

  products.forEach((p) => references.push({ module: 'Product', id: p._id, label: p.name, slug: p.slug }));
  categories.forEach((c) => references.push({ module: 'Category', id: c._id, label: c.name, slug: c.slug }));
  blogs.forEach((b) => references.push({ module: 'Blog', id: b._id, label: b.title, slug: b.slug }));
  sections.forEach((s) =>
    references.push({ module: 'PageSection', id: s._id, label: `${s.pageSlug} / ${s.sectionKey}` }),
  );
  pages.forEach((p) => references.push({ module: 'PageSEO', id: p._id, label: p.title, slug: p.slug }));
  if (home) references.push({ module: 'HomeSettings', id: home._id, label: 'Homepage Settings' });
  if (siteSettings) references.push({ module: 'WebsiteSetting', id: siteSettings._id, label: 'Global Branding' });
  builderModels.forEach((m) => references.push({ module: 'BuilderModel', id: m._id, label: m.name }));
  builderPatterns.forEach((p) => references.push({ module: 'BuilderPattern', id: p._id, label: p.name }));
  builderLogos.forEach((l) => references.push({ module: 'BuilderLogo', id: l._id, label: l.name }));

  return references;
}

/**
 * Uploads one Multer file cleanly to Cloudinary (or safe local fallback if unconfigured)
 * and persists a normalized Media record with responsive URLs.
 */
export async function ingestUploadedFile(file, { folder = 'zarkowear/uploads', title = '', altText = '', caption = '', tags = [], uploadedBy = null } = {}) {
  if (!file) {
    throw new Error('No file provided');
  }

  const rType = resolveResourceType(file.mimetype, file.originalname);

  if (isCloudinaryConfigured()) {
    const result = await uploadToCloudinary(file, { folder, resourceType: rType });
    // Remove temporary local file after successful Cloudinary upload
    if (file.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }

    const resourceType = result.resource_type === 'video' ? 'video' : result.resource_type === 'raw' ? 'raw' : 'image';
    const variants = buildMediaVariants({
      publicId: result.public_id,
      resourceType,
      format: result.format || '',
      secureUrl: result.secure_url,
    });

    const doc = await Media.findOneAndUpdate(
      { publicId: result.public_id },
      {
        publicId: result.public_id,
        assetId: result.asset_id || '',
        secureUrl: result.secure_url,
        originalUrl: variants.originalUrl,
        optimizedUrl: variants.optimizedUrl,
        thumbnailUrl: variants.thumbnailUrl,
        mediumUrl: variants.mediumUrl,
        largeUrl: variants.largeUrl,
        posterUrl: variants.posterUrl,
        hlsUrl: variants.hlsUrl,
        resourceType,
        format: result.format || '',
        mimeType: file.mimetype || '',
        width: result.width || 0,
        height: result.height || 0,
        bytes: result.bytes || file.size || 0,
        duration: result.duration || 0,
        folder,
        originalFilename: file.originalname || '',
        title: title || file.originalname || result.public_id,
        altText: altText || title || file.originalname || '',
        caption,
        tags,
        uploadedBy,
        deletedAt: null,
      },
      { new: true, upsert: true },
    );
    return doc;
  }

  // Fallback local storage if Cloudinary env vars are not present
  const filename = file.filename || `${Date.now()}_${file.originalname}`;
  const localUrl = `/uploads/${filename}`;
  return Media.create({
    publicId: `local/${filename}`,
    secureUrl: localUrl,
    originalUrl: localUrl,
    optimizedUrl: localUrl,
    thumbnailUrl: localUrl,
    mediumUrl: localUrl,
    largeUrl: localUrl,
    resourceType: rType === 'auto' ? 'image' : rType,
    mimeType: file.mimetype || '',
    bytes: file.size || 0,
    folder,
    originalFilename: file.originalname || filename,
    title: title || file.originalname || filename,
    altText: altText || file.originalname || '',
    caption,
    tags,
    uploadedBy,
  });
}

export async function destroyMediaAsset(asset) {
  if (isCloudinaryConfigured() && asset.publicId && !asset.publicId.startsWith('local/')) {
    await deleteFromCloudinary(asset.publicId, asset.resourceType || 'image');
  }
  asset.deletedAt = new Date();
  await asset.save();
  return asset;
}
