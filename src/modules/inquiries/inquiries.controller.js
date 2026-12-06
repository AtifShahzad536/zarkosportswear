import { Inquiry } from './Inquiry.model.js';
import { InquiryNote } from './InquiryNote.model.js';
import { InquiryActivity } from './InquiryActivity.model.js';
import { Notification } from '../notifications/Notification.model.js';
import { sendMail } from '../../config/mail.js';
import { uploadBase64ToCloudinary } from '../../config/cloudinary.js';
import { ingestUploadedFile } from '../media/media.service.js';
import { asyncHandler, created, fail, ok, parsePagination } from '../../utils/apiResponse.js';
import { escapeRegex } from '../../utils/slugify.js';
import { stripHtml } from '../../utils/sanitize.js';
import { logActivity } from '../audit/audit.service.js';

const THREE_D_BUCKET_MATCH = {
  $or: [
    { type: '3d_design' },
    { modelUrl: { $exists: true, $nin: ['', null] } },
    { 'designConfig.snapshots.front': { $exists: true, $nin: ['', null] } },
    { 'roster.0': { $exists: true } },
  ],
};

function applyBucketFilter(filter, bucket) {
  if (bucket === '3d') {
    filter.$and = [...(filter.$and || []), THREE_D_BUCKET_MATCH];
  } else if (bucket === 'club') {
    filter.type = 'club_store_registration';
  } else if (bucket === 'general') {
    filter.$and = [
      ...(filter.$and || []),
      { type: { $nin: ['3d_design', 'club_store_registration'] } },
      { modelUrl: { $in: ['', null] } },
      { 'designConfig.snapshots.front': { $in: ['', null] } },
    ];
  }
}

function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Handles public contact, club/store registration, quote, and 3D custom builder inquiries.
 */
async function processInquirySubmission(req, defaultType) {
  const body = req.body || {};
  const allowedTypes = ['custom', '3d_design', 'contact', 'club_store_registration', 'quote', 'mockup'];
  let type = allowedTypes.includes(body.type) ? body.type : defaultType;

  const name = stripHtml(body.name || body.contactName || '');
  const email = String(body.email || '').trim().toLowerCase();
  if (!name || !email) {
    throw Object.assign(new Error('Name and email are required'), { status: 400 });
  }

  let fileUrl = String(body.fileUrl || '');
  if (req.file) {
    try {
      const uploaded = await ingestUploadedFile(req.file, { folder: 'zarkowear/inquiries', title: `${name} attachment` });
      fileUrl = uploaded.secureUrl;
    } catch (err) {
      console.warn('[Inquiry] Attachment upload failed:', err?.message || err);
    }
  }

  // Handle 3D customizer multi-angle snapshots & structured metadata if present
  const designConfig = parseJsonSafe(body.designConfig, {}) || {};
  const layersMetadata = parseJsonSafe(body.layersMetadata, {}) || {};
  const roster = Array.isArray(parseJsonSafe(body.roster, [])) ? parseJsonSafe(body.roster, []) : [];
  const metadata = parseJsonSafe(body.metadata, {}) || {};

  if (designConfig?.snapshots && typeof designConfig.snapshots === 'object') {
    const uploadedSnaps = {};
    for (const [angle, b64] of Object.entries(designConfig.snapshots)) {
      if (typeof b64 === 'string' && b64.startsWith('data:image')) {
        const url = await uploadBase64ToCloudinary(b64, { folder: 'zarkowear/snapshots' });
        if (url) uploadedSnaps[angle] = url;
      } else if (typeof b64 === 'string' && b64.startsWith('http')) {
        uploadedSnaps[angle] = b64;
      }
    }
    designConfig.snapshots = uploadedSnaps;
  }

  if (fileUrl.startsWith('data:image')) {
    fileUrl = (await uploadBase64ToCloudinary(fileUrl, { folder: 'zarkowear/snapshots' })) || designConfig?.snapshots?.front || '';
  }

  // Automatically promote 3D builder payloads to 3d_design if submitted via legacy endpoint
  const modelUrl = String(body.modelUrl || '');
  if (type === 'custom' && (modelUrl || designConfig?.snapshots?.front || roster.length > 0)) {
    type = '3d_design';
  }

  const parsedQty = Number.parseInt(String(body.quantity ?? '').replace(/[^\d]/g, ''), 10);
  const inquiry = await Inquiry.create({
    type,
    name,
    email,
    phone: stripHtml(body.phone || ''),
    company: stripHtml(body.company || body.organization || body.clubName || metadata?.orgName || ''),
    sport: stripHtml(body.sport || ''),
    quantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : roster.length || null,
    country: stripHtml(body.country || metadata?.country || metadata?.location || ''),
    sourcePage: stripHtml(body.sourcePage || req.headers.referer || ''),
    message: stripHtml(body.message || body.details || ''),
    fileUrl,
    modelName: stripHtml(body.modelName || ''),
    modelUrl,
    roster,
    metadata,
    layersMetadata,
    designConfig,
    status: 'Pending',
  });

  const notifTarget =
    type === '3d_design'
      ? `/admin/3d-queries?id=${inquiry._id}`
      : type === 'club_store_registration'
        ? `/admin/club-queries?id=${inquiry._id}`
        : `/admin/inquiries?id=${inquiry._id}`;

  await Promise.all([
    InquiryActivity.create({
      inquiryId: inquiry._id,
      actorName: name,
      action: 'created',
      summary: `Submitted ${type.replace(/_/g, ' ')} inquiry`,
    }),
    Notification.create({
      title: `New ${type.replace(/_/g, ' ')} inquiry`,
      message: `${name} (${email}) submitted a request${inquiry.sport ? ` for ${inquiry.sport}` : ''}.`,
      type: 'inquiry',
      link: notifTarget,
      metadata: { inquiryId: inquiry._id, inquiryType: type },
    }),
    sendMail({
      subject: `[ZARKO Lead] ${type.toUpperCase()} — ${name}`,
      replyTo: email,
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${inquiry.phone}\nCompany/Club: ${inquiry.company}\nSport: ${inquiry.sport}\nQuantity: ${inquiry.quantity || 'N/A'}\n\nMessage:\n${inquiry.message}\n\nAttachment: ${fileUrl || 'None'}`,
    }),
  ]);

  return inquiry;
}

export const submitContactInquiry = asyncHandler(async (req, res) => {
  const inquiry = await processInquirySubmission(req, 'contact');
  return created(res, { id: inquiry._id, inquiry }, 'Inquiry received! Our Sialkot art team will respond shortly.');
});

export const submitCustomInquiry = asyncHandler(async (req, res) => {
  const inquiry = await processInquirySubmission(req, 'custom');
  return created(res, { id: inquiry._id, inquiry }, 'Custom uniform request submitted!');
});

export const listAdminInquiries = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const filter = { deletedAt: null };

  if (req.query.bucket) {
    applyBucketFilter(filter, String(req.query.bucket));
  } else if (req.query.type) {
    const types = String(req.query.type).split(',').map((s) => s.trim()).filter(Boolean);
    filter.type = types.length > 1 ? { $in: types } : types[0];
  }
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.priority) filter.priority = String(req.query.priority);
  if (req.query.archived === 'true') filter.isArchived = true;
  else if (req.query.archived !== 'all') filter.isArchived = { $ne: true };

  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ name: rx }, { email: rx }, { company: rx }, { sport: rx }, { modelName: rx }, { message: rx }] },
    ];
  }

  const [items, total] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Inquiry.countDocuments(filter),
  ]);

  return ok(res, { items }, 'Inquiries list', {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const getAdminInquiryDetail = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, deletedAt: null }).lean();
  if (!inquiry) return fail(res, 404, 'Inquiry not found', 'NOT_FOUND');

  const [notes, activities] = await Promise.all([
    InquiryNote.find({ inquiryId: inquiry._id }).sort({ createdAt: -1 }).lean(),
    InquiryActivity.find({ inquiryId: inquiry._id }).sort({ createdAt: -1 }).lean(),
  ]);

  return ok(res, { inquiry, notes, activities });
});

export const updateAdminInquiry = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, deletedAt: null });
  if (!inquiry) return fail(res, 404, 'Inquiry not found', 'NOT_FOUND');

  const prevStatus = inquiry.status;
  const fields = ['status', 'priority', 'assignedTo', 'tags', 'admin_note', 'isArchived'];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) inquiry[f] = req.body[f];
  });
  await inquiry.save();

  const summary =
    req.body.status && prevStatus !== req.body.status
      ? `Status changed from ${prevStatus} to ${req.body.status}`
      : 'Inquiry updated';

  await Promise.all([
    InquiryActivity.create({
      inquiryId: inquiry._id,
      actorId: req.user?.id || null,
      actorName: req.user?.name || req.user?.email || 'Admin',
      action: 'updated',
      summary,
    }),
    logActivity({ req, action: 'update', module: 'inquiries', targetId: inquiry._id, targetLabel: inquiry.email }),
  ]);

  return ok(res, { inquiry }, 'Inquiry updated');
});

export const addInquiryNote = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, deletedAt: null });
  if (!inquiry) return fail(res, 404, 'Inquiry not found', 'NOT_FOUND');

  const noteText = stripHtml(req.body?.note || '');
  if (!noteText) return fail(res, 400, 'Note text is required', 'VALIDATION_ERROR');

  const note = await InquiryNote.create({
    inquiryId: inquiry._id,
    authorId: req.user?.id || null,
    authorName: req.user?.name || req.user?.email || 'Admin',
    note: noteText,
  });

  await InquiryActivity.create({
    inquiryId: inquiry._id,
    actorId: req.user?.id || null,
    actorName: req.user?.name || req.user?.email || 'Admin',
    action: 'note_added',
    summary: 'Added internal CRM note',
  });

  return created(res, { note }, 'Note added');
});

export const deleteAdminInquiry = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, deletedAt: null });
  if (!inquiry) return fail(res, 404, 'Inquiry not found', 'NOT_FOUND');

  inquiry.deletedAt = new Date();
  await inquiry.save();
  await logActivity({ req, action: 'delete', module: 'inquiries', targetId: inquiry._id, targetLabel: inquiry.email });
  return ok(res, {}, 'Inquiry archived safely');
});

export const exportInquiriesCsv = asyncHandler(async (req, res) => {
  const filter = { deletedAt: null };
  if (req.query.bucket) applyBucketFilter(filter, String(req.query.bucket));
  else if (req.query.type) filter.type = String(req.query.type);
  if (req.query.status) filter.status = String(req.query.status);

  const items = await Inquiry.find(filter).sort({ createdAt: -1 }).lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Date', 'Type', 'Status', 'Name', 'Email', 'Phone', 'Company', 'Sport', 'Quantity', 'Message'].map(esc).join(','),
    ...items.map((i) =>
      [i.createdAt?.toISOString() || '', i.type, i.status, i.name, i.email, i.phone, i.company, i.sport, i.quantity, i.message]
        .map(esc)
        .join(','),
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="zarko-inquiries.csv"');
  return res.send(rows.join('\n'));
});
