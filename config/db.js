import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let connectionPromise = null;

export const connectDatabase = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    let uri = env.mongodbUri;

    if (!uri) {
      if (env.nodeEnv === 'production') {
        throw new Error('MONGODB_URI environment variable is required in production.');
      }
      try {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        memoryServer = await MongoMemoryServer.create();
        uri = memoryServer.getUri('sahulat');
        console.log('[DB] MONGODB_URI not set; running in-memory MongoDB instance for preview/development.');
      } catch {
        throw new Error(
          'MONGODB_URI is not set in .env. Please add your MongoDB Atlas connection string to backend/.env.'
        );
      }
    }

    mongoose.set('strictQuery', true);
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
      });
    } catch (err) {
      if (
        uri.startsWith('mongodb+srv://') &&
        (err.code === 'ECONNREFUSED' || err.code === 'ETIMEOUT') &&
        err.syscall === 'querySrv'
      ) {
        console.warn('[DB] Local DNS refused SRV lookup; retrying with Google/Cloudflare DNS...');
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await mongoose.connect(uri, {
          serverSelectionTimeoutMS: 10000,
        });
      } else {
        throw err;
      }
    }
    console.log(`[DB] Connected to MongoDB (${mongoose.connection.name || 'sahulat'})`);
    return mongoose.connection;
  })();

  try {
    return await connectionPromise;
  } catch (err) {
    connectionPromise = null;
    throw err;
  }
};

export const disconnectDatabase = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  connectionPromise = null;
};
