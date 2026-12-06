import { Category } from '../categories/Category.model.js';
import { Product } from '../products/Product.model.js';
import { Inquiry } from '../inquiries/Inquiry.model.js';
import { Blog } from '../blogs/Blog.model.js';
import { Media } from '../media/Media.model.js';
import { Page } from '../pages/Page.model.js';
import { ActivityLog } from '../audit/ActivityLog.model.js';
import { Notification } from '../notifications/Notification.model.js';
import { User } from '../users/User.model.js';
import { asyncHandler, ok } from '../../utils/apiResponse.js';

/**
 * Computes real-time operational KPIs, 14-day inquiry trend series, status distribution,
 * and catalog breakdown directly from MongoDB collections.
 */
export const getDashboardSummary = asyncHandler(async (_req, res) => {
  const now = new Date();
  const days14Ago = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);

  const [
    totalProducts,
    publishedProducts,
    totalCategories,
    totalInquiries,
    pendingInquiries,
    totalBlogs,
    totalMedia,
    totalPages,
    totalUsers,
    unreadNotifications,
    threeDQueriesCount,
    pendingThreeDQueries,
    clubQueriesCount,
    pendingClubQueries,
    generalQueriesCount,
    pendingGeneralQueries,
    recentInquiries,
    recentActivities,
    inquiryByStatus,
    inquiryByType,
    dailyTrendRaw,
    productsPerCategory,
  ] = await Promise.all([
    Product.countDocuments({ deletedAt: null }),
    Product.countDocuments({ deletedAt: null, status: 'published' }),
    Category.countDocuments({ deletedAt: null }),
    Inquiry.countDocuments({ deletedAt: null }),
    Inquiry.countDocuments({ deletedAt: null, status: { $in: ['Pending', 'New'] } }),
    Blog.countDocuments({ deletedAt: null }),
    Media.countDocuments({ deletedAt: null }),
    Page.countDocuments({ deletedAt: null }),
    User.countDocuments({ deletedAt: null }),
    Notification.countDocuments({ isRead: false }),
    Inquiry.countDocuments({
      deletedAt: null,
      $or: [
        { type: '3d_design' },
        { modelUrl: { $exists: true, $nin: ['', null] } },
        { 'designConfig.snapshots.front': { $exists: true, $nin: ['', null] } },
        { 'roster.0': { $exists: true } },
      ],
    }),
    Inquiry.countDocuments({
      deletedAt: null,
      status: { $in: ['Pending', 'New'] },
      $or: [
        { type: '3d_design' },
        { modelUrl: { $exists: true, $nin: ['', null] } },
        { 'designConfig.snapshots.front': { $exists: true, $nin: ['', null] } },
        { 'roster.0': { $exists: true } },
      ],
    }),
    Inquiry.countDocuments({ deletedAt: null, type: 'club_store_registration' }),
    Inquiry.countDocuments({ deletedAt: null, type: 'club_store_registration', status: { $in: ['Pending', 'New'] } }),
    Inquiry.countDocuments({
      deletedAt: null,
      type: { $nin: ['3d_design', 'club_store_registration'] },
      modelUrl: { $in: ['', null] },
      'designConfig.snapshots.front': { $in: ['', null] },
    }),
    Inquiry.countDocuments({
      deletedAt: null,
      status: { $in: ['Pending', 'New'] },
      type: { $nin: ['3d_design', 'club_store_registration'] },
      modelUrl: { $in: ['', null] },
      'designConfig.snapshots.front': { $in: ['', null] },
    }),
    Inquiry.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(8).lean(),
    ActivityLog.find({}).sort({ createdAt: -1 }).limit(10).lean(),
    Inquiry.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Inquiry.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Inquiry.aggregate([
      { $match: { deletedAt: null, createdAt: { $gte: days14Ago } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Product.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$categorySlug', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
  ]);

  // Fill empty calendar days across the 14-day window
  const trendMap = new Map(dailyTrendRaw.map((d) => [d._id, d.count]));
  const inquiryTrend = [];
  for (let i = 13; i >= 0; i -= 1) {
    const dt = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = dt.toISOString().slice(0, 10);
    inquiryTrend.push({ date: key, label: key.slice(5), count: trendMap.get(key) || 0 });
  }

  return ok(res, {
    kpis: {
      totalProducts,
      publishedProducts,
      totalCategories,
      totalInquiries,
      pendingInquiries,
      totalBlogs,
      totalMedia,
      totalPages,
      totalUsers,
      unreadNotifications,
      threeDQueriesCount,
      pendingThreeDQueries,
      clubQueriesCount,
      pendingClubQueries,
      generalQueriesCount,
      pendingGeneralQueries,
    },
    charts: {
      inquiryTrend,
      inquiryByStatus: inquiryByStatus.map((x) => ({ status: x._id || 'Pending', count: x.count })),
      inquiryByType: inquiryByType.map((x) => ({ type: x._id || 'contact', count: x.count })),
      productsPerCategory: productsPerCategory.map((x) => ({ category: x._id, count: x.count })),
    },
    recentInquiries,
    recentActivities,
  });
});

export const getAnalyticsOverview = asyncHandler(async (_req, res) => {
  const [statusAgg, mediaAgg, blogViews] = await Promise.all([
    Inquiry.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: { type: '$type', status: '$status' }, count: { $sum: 1 } } },
    ]),
    Media.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$resourceType', count: { $sum: 1 }, totalBytes: { $sum: '$bytes' } } },
    ]),
    Blog.find({ deletedAt: null }).sort({ viewsCount: -1 }).limit(10).select('title slug viewsCount status').lean(),
  ]);

  return ok(res, {
    inquiryBreakdown: statusAgg,
    mediaStorage: mediaAgg,
    topBlogs: blogViews,
    ga4Configured: Boolean(process.env.GA_PROPERTY_ID && process.env.GA_CLIENT_EMAIL && process.env.GA_PRIVATE_KEY),
  });
});
