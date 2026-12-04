import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { config } from '../config/env.js';

const isReadOnlyFs = process.env.VERCEL === '1';

function createStorage() {
  if (isReadOnlyFs) {
    return multer.memoryStorage();
  }
  const uploadDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const base = path.basename(file.originalname || 'file', ext).replace(/[^a-z0-9-_]/gi, '_').slice(0, 60);
      cb(null, `${Date.now()}_${base || 'upload'}${ext}`);
    },
  });
}

const ALLOWED_IMAGE_AND_MEDIA_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'model/gltf-binary',
  'model/gltf+json',
  'application/octet-stream',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|gif|svg|mp4|webm|mov|pdf|glb|gltf|bin|ai|eps)$/i;

function mediaFileFilter(_req, file, cb) {
  const extOk = ALLOWED_EXTENSIONS.test(file.originalname || '');
  const mimeOk = ALLOWED_IMAGE_AND_MEDIA_TYPES.has((file.mimetype || '').toLowerCase());
  if (extOk || mimeOk) {
    return cb(null, true);
  }
  const err = new Error(`Unsupported file type (${file.mimetype || 'unknown'})`);
  err.status = 400;
  return cb(err);
}

const storage = createStorage();

export const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxVideoBytes },
  fileFilter: mediaFileFilter,
});

export const uploadInquiryAttachment = multer({
  storage,
  limits: { fileSize: config.upload.maxModelBytes },
  fileFilter: mediaFileFilter,
});

export default upload;
