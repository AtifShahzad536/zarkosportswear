import { ActivityLog } from './ActivityLog.model.js';

/**
 * Records an immutable audit entry for CMS/admin actions without throwing on logging failure.
 */
export async function logActivity({
  req,
  user,
  action,
  module,
  targetId = '',
  targetLabel = '',
  before = null,
  after = null,
  metadata = {},
}) {
  try {
    const actor = user || req?.user || {};
    await ActivityLog.create({
      userId: actor.id || actor._id || null,
      userEmail: actor.email || 'system',
      userRole: actor.role || 'system',
      action,
      module,
      targetId: targetId ? String(targetId) : '',
      targetLabel: targetLabel ? String(targetLabel).slice(0, 180) : '',
      ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || '',
      userAgent: req?.headers?.['user-agent'] || '',
      before,
      after,
      metadata,
    });
  } catch (err) {
    console.warn('[Audit] Failed to record activity log:', err?.message || err);
  }
}
