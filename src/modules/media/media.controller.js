import { Media } from './Media.model.js';
import { destroyMediaAsset, findMediaReferences, ingestUploadedFile } from './media.service.js';
import { generateCloudinarySignature, isCloudinaryConfigured } from '../../config/cloudinary.js';
import { config } from '../../config/env.js';
import { asyncHandler, created, fail, ok, parsePagination } from '../../utils/apiResponse.js';
import { escapeRegex } from '../../utils/slugify.js';
import { logActivity } from '../audit/audit.service.js';

export const listMedia = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const filter = { deletedAt: null };

  if (req.query.resourceType && ['image', 'video', 'raw'].includes(req.query.resourceType)) {
    filter.resourceType = req.query.resourceType;
  }
  if (req.query.folder) {
    filter.folder = String(req.query.folder);
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ title: rx }, { altText: rx }, { originalFilename: rx }, { tags: rx }];
  }

  const [items, total, folders] = await Promise.all([
    Media.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Media.countDocuments(filter),
    Media.distinct('folder', { deletedAt: null }),
  ]);

  return ok(res, { items, folders, cloudinaryConfigured: isCloudinaryConfigured() }, 'Media library', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const uploadMedia = asyncHandler(async (req, res) => {
  const folder = String(req.body?.folder || `${config.cloudinary.baseFolder}/uploads`).trim();
  const files = req.files?.length ? req.files : req.file ? [req.file] : [];

  if (!files.length) {
    return fail(res, 400, 'No files uploaded', 'VALIDATION_ERROR');
  }

  const uploaded = [];
  for (const file of files) {
    const mediaDoc = await ingestUploadedFile(file, {
      folder,
      title: req.body?.title || '',
      altText: req.body?.altText || '',
      caption: req.body?.caption || '',
      tags: req.body?.tags ? String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean) : [],
      uploadedBy: req.user?.id || null,
    });
    uploaded.push(mediaDoc);
  }

  await logActivity({
    req,
    action: 'upload',
    module: 'media',
    targetLabel: `${uploaded.length} asset(s) to ${folder}`,
  });

  // Backward-compatible `url` + `media` fields for existing admin callers
  return created(res, {
    url: uploaded[0]?.optimizedUrl || uploaded[0]?.secureUrl || '',
    media: uploaded[0],
    items: uploaded,
  });
});

export const getCloudinarySignature = asyncHandler(async (req, res) => {
  if (!isCloudinaryConfigured()) {
    return fail(res, 503, 'Cloudinary is not configured', 'SERVICE_UNAVAILABLE');
  }
  const folder = String(req.query?.folder || `${config.cloudinary.baseFolder}/uploads`).trim();
  const signature = generateCloudinarySignature(folder);
  return ok(res, signature);
});

export const registerDirectUpload = asyncHandler(async (req, res) => {
  const { publicId, secureUrl, resourceType = 'image', format = '', width = 0, height = 0, bytes = 0, duration = 0, folder = 'zarkowear/uploads', originalFilename = '', title = '', altText = '' } = req.body || {};
  if (!publicId || !secureUrl) {
    return fail(res, 400, 'publicId and secureUrl are required', 'VALIDATION_ERROR');
  }

  const doc = await Media.findOneAndUpdate(
    { publicId },
    {
      publicId,
      secureUrl,
      originalUrl: secureUrl,
      optimizedUrl: secureUrl,
      thumbnailUrl: secureUrl,
      mediumUrl: secureUrl,
      largeUrl: secureUrl,
      resourceType,
      format,
      width,
      height,
      bytes,
      duration,
      folder,
      originalFilename,
      title: title || originalFilename || publicId,
      altText: altText || originalFilename || '',
      uploadedBy: req.user?.id || null,
      deletedAt: null,
    },
    { new: true, upsert: true },
  );

  await logActivity({ req, action: 'register_media', module: 'media', targetId: doc._id, targetLabel: doc.title });
  return created(res, { media: doc });
});

export const updateMedia = asyncHandler(async (req, res) => {
  const asset = await Media.findOne({ _id: req.params.id, deletedAt: null });
  if (!asset) return fail(res, 404, 'Media asset not found', 'NOT_FOUND');

  if (req.body.title !== undefined) asset.title = String(req.body.title).trim();
  if (req.body.altText !== undefined) asset.altText = String(req.body.altText).trim();
  if (req.body.caption !== undefined) asset.caption = String(req.body.caption).trim();
  if (req.body.folder !== undefined) asset.folder = String(req.body.folder).trim();
  if (Array.isArray(req.body.tags)) asset.tags = req.body.tags;

  await asset.save();
  await logActivity({ req, action: 'update', module: 'media', targetId: asset._id, targetLabel: asset.title });
  return ok(res, { media: asset }, 'Media metadata updated');
});

export const checkMediaUsage = asyncHandler(async (req, res) => {
  const asset = await Media.findOne({ _id: req.params.id, deletedAt: null }).lean();
  if (!asset) return fail(res, 404, 'Media asset not found', 'NOT_FOUND');
  const references = await findMediaReferences(asset);
  return ok(res, { inUse: references.length > 0, count: references.length, references });
});

export const deleteMedia = asyncHandler(async (req, res) => {
  const asset = await Media.findOne({ _id: req.params.id, deletedAt: null });
  if (!asset) return fail(res, 404, 'Media asset not found', 'NOT_FOUND');

  const force = req.query.force === 'true';
  const references = await findMediaReferences(asset);
  if (references.length > 0 && !force) {
    return fail(
      res,
      409,
      `Asset is referenced by ${references.length} item(s). Remove references or confirm force delete.`,
      'MEDIA_IN_USE',
      { references },
    );
  }

  await destroyMediaAsset(asset);
  await logActivity({ req, action: 'delete', module: 'media', targetId: asset._id, targetLabel: asset.title });
  return ok(res, {}, 'Media asset deleted cleanly');
});
