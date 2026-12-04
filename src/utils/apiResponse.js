/**
 * Standardized API JSON response helpers for consistent /api/v1 responses.
 */
export function ok(res, data = {}, message = 'Success', meta = undefined, status = 200) {
  const payload = { ok: true, success: true, message, data };
  if (meta !== undefined) payload.meta = meta;
  return res.status(status).json(payload);
}

export function created(res, data = {}, message = 'Created', meta = undefined) {
  return ok(res, data, message, meta, 201);
}

export function fail(res, status = 400, message = 'Request failed', code = 'BAD_REQUEST', details = undefined) {
  const payload = { ok: false, success: false, error: message, message, code };
  if (details !== undefined) payload.details = details;
  return res.status(status).json(payload);
}

/**
 * Extracts normalized pagination parameters from Express req.query.
 */
export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Wraps async Express handlers to forward thrown errors into errorHandler.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
