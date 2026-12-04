import mongoose from 'mongoose';
import dns from 'dns';
import { config } from './env.js';

// Workaround for local Windows ISP DNS refusing SRV queries against MongoDB Atlas clusters
if (process.platform === 'win32' && process.env.VERCEL !== '1') {
  try {
    dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  } catch (err) {
    console.warn('[DNS] Could not override DNS servers:', err?.message || err);
  }
}

let connectionPromise = null;

/**
 * Connects to MongoDB using Mongoose connection pooling.
 * Preserves existing connections across warm serverless invocations.
 */
export async function connectDB(uri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  const mongoUri = uri || config.mongoUri || (!config.isProduction && !config.isVercel ? 'mongodb://127.0.0.1:27017/zarkowear' : '');
  if (!mongoUri) {
    const err = new Error('MONGODB_URI environment variable is not configured.');
    err.status = 503;
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  mongoose.set('strictQuery', true);

  connectionPromise = mongoose
    .connect(mongoUri, {
      serverSelectionTimeoutMS: config.isVercel ? 6000 : 12000,
      maxPoolSize: config.isVercel ? 10 : 20,
      minPoolSize: config.isVercel ? 0 : 2,
    })
    .then((conn) => {
      console.log(`[Mongo] Connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn.connection;
    })
    .catch((err) => {
      connectionPromise = null;
      console.error('[Mongo] Connection failed:', err?.message || err);
      err.status = err.status || 503;
      err.code = err.code || 'DB_CONNECTION_FAILED';
      throw err;
    });

  return connectionPromise;
}

/**
 * Cleanly closes MongoDB connection during graceful shutdown.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
    connectionPromise = null;
  }
}

export default connectDB;
