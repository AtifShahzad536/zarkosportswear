import { connectDB, disconnectDB } from '../config/db.js';
import { createZarkoBackup } from '../modules/backup/backup.service.js';

async function run() {
  await connectDB();
  const note = process.argv[2] || 'CLI safety backup';
  const { record } = await createZarkoBackup({ createdBy: 'cli-script', note });
  console.log('[Backup] Saved:', record.filename, `(${record.fileSizeBytes} bytes)`);
  console.log('[Backup] Record counts:', record.recordCounts);
  await disconnectDB();
}

run().catch((err) => {
  console.error('[Backup] Failed:', err);
  process.exit(1);
});
