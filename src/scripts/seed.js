import { runMigrations } from './migrate.js';
import { disconnectDB } from '../config/db.js';

async function seed() {
  console.log('[Seed] Running idempotent CMS default seed (never overwrites existing records)...');
  await runMigrations({ closeOnFinish: false });
  await disconnectDB();
  console.log('[Seed] Completed cleanly.');
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
