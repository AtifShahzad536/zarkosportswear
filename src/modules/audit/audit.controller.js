import { ActivityLog } from './ActivityLog.model.js';
import { asyncHandler, ok, parsePagination } from '../../utils/apiResponse.js';
import { escapeRegex } from '../../utils/slugify.js';

export const listActivityLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const filter = {};

  if (req.query.module) filter.module = String(req.query.module);
  if (req.query.action) filter.action = String(req.query.action);
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ userEmail: rx }, { targetLabel: rx }, { action: rx }, { module: rx }];
  }

  const [items, total] = await Promise.all([
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return ok(res, { items }, 'Activity logs', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});
