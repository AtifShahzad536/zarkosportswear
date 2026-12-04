import { config } from '../config/env.js';

/**
 * Typed HTTP error helper for controllers and services.
 */
export class AppError extends Error {
  constructor(status = 500, message = 'Internal server error', code = 'SERVER_ERROR', details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Express 404 handler for unmatched API routes.
 */
export function notFoundHandler(req, res) {
  return res.status(404).json({
    ok: false,
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

/**
 * Centralized Express error middleware returning safe structured JSON.
 */
export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || (err.name === 'ValidationError' ? 400 : err.code === 11000 ? 409 : 500);
  const code =
    err.code === 11000
      ? 'DUPLICATE_KEY'
      : err.name === 'CastError'
        ? 'INVALID_ID'
        : err.name === 'MulterError'
          ? 'UPLOAD_ERROR'
          : err.code || 'SERVER_ERROR';

  let message = err.message || 'Internal server error';
  if (err.code === 11000) {
    const dupFields = Object.keys(err.keyPattern || {});
    message = dupFields.length ? `Duplicate value for ${dupFields.join(', ')}` : 'Duplicate record already exists';
  } else if (err.name === 'CastError') {
    message = `Invalid identifier for field "${err.path}"`;
  } else if (status >= 500 && config.isProduction) {
    message = 'Internal server error';
  }

  if (status >= 500) {
    console.error(`[Error ${status}] ${req.method} ${req.originalUrl}:`, err);
  }

  return res.status(status).json({
    ok: false,
    success: false,
    error: message,
    message,
    code,
    ...(err.details ? { details: err.details } : {}),
  });
}
