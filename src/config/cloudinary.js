import { v2 as cloudinary } from 'cloudinary';
import { config } from './env.js';

const { cloudName, apiKey, apiSecret, baseFolder } = config.cloudinary;

if (cloudName && apiKey && apiSecret) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

/**
 * Returns true if all required Cloudinary credentials are present.
 */
export function isCloudinaryConfigured() {
  return Boolean(cloudName && apiKey && apiSecret);
}

/**
 * Resolves Cloudinary resource_type from mimetype and filename.
 */
export function resolveResourceType(mimetype = '', originalname = '') {
  if (originalname && /\.(glb|gltf|bin|pdf|ai|eps|svg)$/i.test(originalname) && !mimetype.startsWith('image/svg')) {
    return /\.(glb|gltf|bin|pdf|ai|eps)$/i.test(originalname) ? 'raw' : 'image';
  }
  if (mimetype.startsWith('video/')) return 'video';
  if (mimetype.startsWith('image/')) return 'image';
  return 'auto';
}

/**
 * Builds responsive & optimized Cloudinary delivery URLs for images and videos.
 */
export function buildMediaVariants({ publicId, resourceType = 'image', format = '', secureUrl = '' }) {
  if (!publicId || !cloudName) {
    return {
      originalUrl: secureUrl,
      optimizedUrl: secureUrl,
      thumbnailUrl: secureUrl,
      mediumUrl: secureUrl,
      largeUrl: secureUrl,
      posterUrl: '',
      hlsUrl: '',
    };
  }

  if (resourceType === 'raw') {
    return {
      originalUrl: secureUrl,
      optimizedUrl: secureUrl,
      thumbnailUrl: '',
      mediumUrl: '',
      largeUrl: '',
      posterUrl: '',
      hlsUrl: '',
    };
  }

  if (resourceType === 'video') {
    const optimizedUrl = cloudinary.url(publicId, {
      resource_type: 'video',
      fetch_format: 'auto',
      quality: 'auto',
      secure: true,
    });
    const posterUrl = cloudinary.url(publicId, {
      resource_type: 'video',
      format: 'jpg',
      transformation: [{ start_offset: '1' }, { width: 1200, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
      secure: true,
    });
    const thumbnailUrl = cloudinary.url(publicId, {
      resource_type: 'video',
      format: 'jpg',
      transformation: [{ start_offset: '1' }, { width: 480, height: 270, crop: 'fill', quality: 'auto', fetch_format: 'auto' }],
      secure: true,
    });
    const hlsUrl = cloudinary.url(publicId, {
      resource_type: 'video',
      streaming_profile: 'auto',
      format: 'm3u8',
      secure: true,
    });
    return {
      originalUrl: secureUrl || optimizedUrl,
      optimizedUrl,
      thumbnailUrl,
      mediumUrl: optimizedUrl,
      largeUrl: optimizedUrl,
      posterUrl,
      hlsUrl,
    };
  }

  const mkImg = (transformation) =>
    cloudinary.url(publicId, {
      resource_type: 'image',
      transformation: [...transformation, { fetch_format: 'auto', quality: 'auto' }],
      secure: true,
    });

  return {
    originalUrl: secureUrl,
    optimizedUrl: mkImg([]),
    thumbnailUrl: mkImg([{ width: 400, crop: 'limit' }]),
    mediumUrl: mkImg([{ width: 800, crop: 'limit' }]),
    largeUrl: mkImg([{ width: 1600, crop: 'limit' }]),
    posterUrl: '',
    hlsUrl: '',
    format,
  };
}

/**
 * Uploads a Multer file buffer/path to Cloudinary under a Zarko folder.
 */
export function uploadToCloudinary(file, { folder = `${baseFolder}/uploads`, resourceType, publicId } = {}) {
  if (!file) {
    return Promise.reject(new Error('No file provided for Cloudinary upload'));
  }
  if (!isCloudinaryConfigured()) {
    return Promise.reject(new Error('Cloudinary credentials are not configured'));
  }

  const resolvedType = resourceType || resolveResourceType(file.mimetype, file.originalname);
  const options = {
    folder,
    resource_type: resolvedType,
    use_filename: true,
    unique_filename: !publicId,
    overwrite: Boolean(publicId),
  };
  if (publicId) {
    options.public_id = publicId;
  }

  if (file.buffer) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
        if (err) return reject(err);
        resolve(result);
      });
      stream.end(file.buffer);
    });
  }

  if (file.path) {
    return cloudinary.uploader.upload(file.path, options);
  }

  return Promise.reject(new Error('Uploaded file has neither buffer nor path'));
}

/**
 * Uploads base64 data URI (e.g., 3D builder snapshots) safely to Cloudinary.
 */
export function uploadBase64ToCloudinary(base64Data, { folder = `${baseFolder}/snapshots` } = {}) {
  if (!base64Data || typeof base64Data !== 'string' || !isCloudinaryConfigured()) {
    return Promise.resolve('');
  }
  return cloudinary.uploader
    .upload(base64Data, { folder, resource_type: 'image' })
    .then((result) => result?.secure_url || '')
    .catch((err) => {
      console.error('[Cloudinary] Base64 upload failed:', err?.message || err);
      return '';
    });
}

/**
 * Deletes an asset from Cloudinary by public_id and resourceType.
 */
export async function deleteFromCloudinary(publicId, resourceType = 'image') {
  if (!publicId || !isCloudinaryConfigured()) return { result: 'skipped' };
  const typesToTry = resourceType === 'auto' ? ['image', 'video', 'raw'] : [resourceType];
  for (const rType of typesToTry) {
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: rType, invalidate: true });
    if (res?.result === 'ok' || res?.result === 'not found') {
      return res;
    }
  }
  return { result: 'not_deleted' };
}

/**
 * Generates signed client-side upload parameters for direct browser uploads.
 */
export function generateCloudinarySignature(folder = `${baseFolder}/uploads`) {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured');
  }
  const timestamp = Math.round(Date.now() / 1000);
  const paramsToSign = { timestamp, folder };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);
  return { signature, timestamp, folder, cloudName, apiKey };
}

export default cloudinary;
