import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import cookieParser from 'cookie-parser';
import path from 'path';
import mongoose from 'mongoose';

import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import v1PublicRoutes from './routes/v1.public.routes.js';
import v1AdminRoutes from './routes/v1.admin.routes.js';
import legacyApiRoutes from './routes/legacy.api.routes.js';
import { getRobotsTxt, getSitemapXml } from './modules/seo/seo.controller.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: true, limit: '12mb' }));
  app.use(mongoSanitize({ replaceWith: '_' }));

  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads'), { maxAge: '7d' }));

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      name: 'ZARKO Sportswear Enterprise CMS API',
      version: '1.0.0',
      health: '/api/ping',
      v1Public: '/api/v1/public/bootstrap',
      v1Admin: '/api/v1/admin/dashboard/summary',
    });
  });

  app.get('/api/ping', async (_req, res) => {
    let dbError = '';
    if (config.mongoUri) {
      try {
        await connectDB();
      } catch (err) {
        dbError = err?.message || 'DB connection failed';
      }
    } else {
      dbError = 'MONGODB_URI not configured';
    }
    res.json({
      ok: true,
      service: 'zarko-cms-backend',
      port: config.port,
      dbConfigured: Boolean(config.mongoUri),
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      ...(dbError ? { dbError } : {}),
      timestamp: new Date().toISOString(),
    });
  });

  // Ensure database connection for all data, SEO, and CMS routes
  app.use(async (_req, _res, next) => {
    try {
      await connectDB();
      return next();
    } catch (err) {
      return next(err);
    }
  });

  app.get('/sitemap.xml', getSitemapXml);
  app.get('/robots.txt', getRobotsTxt);

  app.use('/api/v1/public', v1PublicRoutes);
  app.use('/api/v1/admin', v1AdminRoutes);
  app.use('/api', legacyApiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
