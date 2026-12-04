import mongoose from 'mongoose';
import dns from 'dns';
import { config } from './env.js';

// Workaround for Windows/ISP DNS refusing SRV queries against MongoDB Atlas clusters
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (err) {
  console.warn('[DNS] Could not override DNS servers:', err?.message || err);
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

  const mongoUri = uri || config.mongoUri || 'mongodb://127.0.0.1:27017/zarkowear';
  mongoose.set('strictQuery', true);

  connectionPromise = mongoose
    .connect(mongoUri, {
      serverSelectionTimeoutMS: 12000,
      maxPoolSize: 20,
      minPoolSize: 2,
    })
    .then((conn) => {
      console.log(`[Mongo] Connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn.connection;
    })
    .catch((err) => {
      connectionPromise = null;
      console.error('[Mongo] Connection failed:', err?.message || err);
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
