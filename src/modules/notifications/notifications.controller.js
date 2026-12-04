import { Notification } from './Notification.model.js';
import { asyncHandler, fail, ok } from '../../utils/apiResponse.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Number(req.query.limit) || 25);
  const [items, unreadCount] = await Promise.all([
    Notification.find({}).sort({ createdAt: -1 }).limit(limit).lean(),
    Notification.countDocuments({ isRead: false }),
  ]);
  return ok(res, { items, unreadCount });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findByIdAndUpdate(
    req.params.id,
    { isRead: true, readAt: new Date() },
    { new: true },
  ).lean();
  if (!notif) return fail(res, 404, 'Notification not found', 'NOT_FOUND');
  return ok(res, { notification: notif });
});

export const markAllNotificationsRead = asyncHandler(async (_req, res) => {
  await Notification.updateMany({ isRead: false }, { $set: { isRead: true, readAt: new Date() } });
  return ok(res, {}, 'All notifications marked read');
});
