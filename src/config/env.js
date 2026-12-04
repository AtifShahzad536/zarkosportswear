import 'dotenv/config';
import crypto from 'crypto';

const rawCorsOrigin =
  process.env.CORS_ORIGIN ||
  'http://localhost:5173,http://127.0.0.1:5173,https://www.zarkosportswear.com,https://zarkosportswear.com';
const parsedCorsOrigins = rawCorsOrigin
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';
const isVercel = process.env.VERCEL === '1';

// Warn cleanly instead of crashing serverless cold starts if JWT_SECRET is not yet set in hosting env
let resolvedJwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';
if (!resolvedJwtSecret) {
  const seedMaterial = process.env.MONGODB_URI || process.env.CLOUDINARY_API_SECRET || 'zarko-dev-secret';
  resolvedJwtSecret = crypto.createHmac('sha256', seedMaterial).update('zarko-jwt-v1').digest('hex');
  console.warn(
    `[Config] JWT_SECRET not set (${nodeEnv}); using derived fallback secret. Set JWT_SECRET in environment variables for production security.`,
  );
}

export const config = {
  port: Number(process.env.PORT) || 4001,
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isVercel,
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: resolvedJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: parsedCorsOrigins,
  corsOrigin: parsedCorsOrigins.includes('*')
    ? true
    : (origin, callback) => {
        if (!origin) return callback(null, true);
        if (parsedCorsOrigins.includes(origin)) return callback(null, true);
        // Allow Zarko production domains and Vercel preview deployments
        if (/^https:\/\/([a-z0-9-]+\.)*zarkosportswear\.com$/i.test(origin)) {
          return callback(null, true);
        }
        if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
          return callback(null, true);
        }
        // Allow local Vite preview / dev origins in non-production
        if (nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS origin denied: ${origin}`));
      },
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  openaiKey: process.env.OPENAI_API_KEY || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  backendUrl: process.env.BACKEND_URL || `http://localhost:${Number(process.env.PORT) || 4001}`,
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    baseFolder: process.env.CLOUDINARY_BASE_FOLDER || 'zarkowear',
  },
  ga: {
    propertyId: process.env.GA_PROPERTY_ID || '',
    clientEmail: process.env.GA_CLIENT_EMAIL || '',
    privateKey: process.env.GA_PRIVATE_KEY || '',
  },
  upload: {
    maxImageBytes: Number(process.env.MAX_IMAGE_UPLOAD_BYTES) || 15 * 1024 * 1024, // 15MB
    maxVideoBytes: Number(process.env.MAX_VIDEO_UPLOAD_BYTES) || 120 * 1024 * 1024, // 120MB
    maxModelBytes: Number(process.env.MAX_MODEL_UPLOAD_BYTES) || 50 * 1024 * 1024, // 50MB
  },
};

export default config;
