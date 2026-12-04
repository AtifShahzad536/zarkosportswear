import rateLimit from 'express-rate-limit';

const buildLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      success: false,
      error: message,
      message,
      code: 'RATE_LIMIT_EXCEEDED',
    },
  });

export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

export const inquiryRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many inquiries submitted from this IP. Please wait before trying again.',
});

export const aiRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'AI assistant rate limit reached. Please pause briefly before sending another question.',
});

export const adminWriteRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 180,
  message: 'Admin request rate limit reached. Please slow down.',
});
