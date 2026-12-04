import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { BackupRecord } from './BackupRecord.model.js';

// Strict allowlist of Zarko collections (never includes co-tenant collections in shared DB)
export const ZARKO_COLLECTIONS = [
  'users',
  'roles',
  'permissions',
  'categories',
  'products',
  'inquiries',
  'inquiry_notes',
  'inquiry_activities',
  'homesettings',
  'website_settings',
  'pages',
  'page_sections',
  'page_revisions',
  'navigation_menus',
  'social_links',
  'redirects',
  'blogs',
  'blog_categories',
  'media',
  'buildermodels',
  'builderpatterns',
  'builderlogos',
  'activity_logs',
  'notifications',
];

export const BACKUPS_DIR = path.resolve(process.cwd(), 'backups');

/**
 * Exports all Zarko collections cleanly into a timestamped JSON archive.
 * Leaves any co-tenant collections completely untouched.
 */
export async function createZarkoBackup({ createdBy = 'system', note = '' } = {}) {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection not initialized');
  }

  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }

  const existingNames = new Set((await db.listCollections().toArray()).map((c) => c.name));
  const data = {};
  const recordCounts = {};
  const collections = [];

  for (const colName of ZARKO_COLLECTIONS) {
    if (!existingNames.has(colName)) continue;
    const docs = await db.collection(colName).find({}).toArray();
    data[colName] = docs;
    recordCounts[colName] = docs.length;
    collections.push(colName);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `zarko-backup-${stamp}.json`;
  const filePath = path.join(BACKUPS_DIR, filename);

  const payload = {
    meta: {
      system: 'ZARKO Sportswear CMS',
      createdAt: new Date().toISOString(),
      createdBy,
      note,
      database: mongoose.connection.name,
      recordCounts,
    },
    collections: data,
  };

  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  const stats = fs.statSync(filePath);

  const record = await BackupRecord.create({
    filename,
    filePath,
    fileSizeBytes: stats.size,
    collections,
    recordCounts,
    createdBy,
    note,
    status: 'completed',
  });

  return { record, payloadMeta: payload.meta };
}
