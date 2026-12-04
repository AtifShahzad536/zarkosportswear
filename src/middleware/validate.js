/**
 * Express middleware validating req.body, req.query, or req.params using Zod schemas.
 */
export function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      return next();
    } catch (err) {
      const issues = err?.issues?.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return res.status(400).json({
        ok: false,
        success: false,
        error: issues?.[0]?.message || 'Validation failed',
        message: issues?.[0]?.message || 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: issues,
      });
    }
  };
}

export default validate;
