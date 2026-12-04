import mongoose from 'mongoose';

const BackupRecordSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, unique: true },
    filePath: { type: String, default: '' },
    fileSizeBytes: { type: Number, default: 0 },
    collections: { type: [String], default: [] },
    recordCounts: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: String, default: 'system' },
    note: { type: String, default: '' },
    status: { type: String, enum: ['completed', 'failed'], default: 'completed' },
  },
  { timestamps: true, collection: 'backups' },
);

export const BackupRecord =
  mongoose.models.BackupRecord || mongoose.model('BackupRecord', BackupRecordSchema);
