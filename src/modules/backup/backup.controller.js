import fs from 'fs';
import path from 'path';
import { BackupRecord } from './BackupRecord.model.js';
import { BACKUPS_DIR, createZarkoBackup } from './backup.service.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const listBackups = asyncHandler(async (_req, res) => {
  const items = await BackupRecord.find({}).sort({ createdAt: -1 }).limit(30).lean();
  return ok(res, { items });
});

export const triggerBackup = asyncHandler(async (req, res) => {
  const note = String(req.body?.note || 'Admin dashboard backup').trim();
  const { record } = await createZarkoBackup({
    createdBy: req.user?.email || 'admin',
    note,
  });
  await logActivity({ req, action: 'backup', module: 'backup', targetId: record._id, targetLabel: record.filename });
  return created(res, { backup: record }, 'Database backup generated');
});

export const downloadBackup = asyncHandler(async (req, res) => {
  const rec = await BackupRecord.findById(req.params.id).lean();
  if (!rec) return fail(res, 404, 'Backup record not found', 'NOT_FOUND');

  const safePath = path.join(BACKUPS_DIR, path.basename(rec.filename));
  if (!fs.existsSync(safePath)) {
    return fail(res, 404, 'Backup file no longer exists on disk', 'FILE_NOT_FOUND');
  }
  return res.download(safePath, rec.filename);
});
