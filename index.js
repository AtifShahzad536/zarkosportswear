import { config } from './src/config/env.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { app } from './src/app.js';

if (process.env.VERCEL !== '1') {
  const server = app.listen(config.port, async () => {
    try {
      await connectDB();
      console.log(`[ZARKO CMS] API listening on http://localhost:${config.port}`);
    } catch (err) {
      console.error('[ZARKO CMS] Startup DB error:', err?.message || err);
    }
  });

  const shutdown = async (signal) => {
    console.log(`[ZARKO CMS] Received ${signal}, shutting down cleanly...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
