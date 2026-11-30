import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { sendAlert } from '../utils/monitor.js';

let connectingPromise = null;
let retryTimer = null;
let retryDelayMs = 3000;
let isShuttingDown = false;
let listenersRegistered = false;

const getBackoffWithJitter = (baseMs) => {
  const jitter = Math.floor(Math.random() * 1000);
  return baseMs + jitter;
};

const scheduleReconnect = () => {
  if (isShuttingDown || retryTimer || !process.env.MONGO_URI) return;
  if (process.env.NODE_ENV !== 'production') return;

  const waitMs = getBackoffWithJitter(retryDelayMs);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDB();
  }, waitMs);
  retryDelayMs = Math.min(retryDelayMs * 2, 30000);
};

const registerListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    retryDelayMs = 3000;
    logger.info('MongoDB connected', { host: mongoose.connection.host });
  });

  mongoose.connection.on('reconnected', () => {
    retryDelayMs = 3000;
    logger.info('MongoDB reconnected', { host: mongoose.connection.host });
  });

  mongoose.connection.on('disconnected', () => {
    if (isShuttingDown) return;
    logger.warn('MongoDB disconnected');
    if (process.env.NODE_ENV === 'production') {
      sendAlert('mongodb_disconnected', 'MongoDB connection lost; attempting reconnect', {}, 'error').catch(() => {});
      scheduleReconnect();
    }
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error event', { errMessage: err?.message });
  });
};

const connectDB = async () => {
  registerListeners();

  if (!process.env.MONGO_URI) {
    logger.warn('MONGO_URI is not set in environment variables.');
    return null;
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  const isProd = process.env.NODE_ENV === 'production';
  const minPoolSize = Number(process.env.MONGO_MIN_POOL_SIZE ?? (isProd ? 2 : 0));
  const maxPoolSize = Number(process.env.MONGO_MAX_POOL_SIZE ?? 10);

  connectingPromise = mongoose
    .connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS) || 15000,
      socketTimeoutMS: Number(process.env.MONGO_SOCKET_TIMEOUT_MS) || 45000,
      connectTimeoutMS: 15000,
      heartbeatFrequencyMS: 10000,
      maxPoolSize,
      minPoolSize
    })
    .then((conn) => {
      retryDelayMs = 3000;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      return conn;
    })
    .catch((error) => {
      logger.error('MongoDB initial connection failed', { errMessage: error.message });
      if (isProd) {
        sendAlert('mongodb_connect_failed', 'Initial MongoDB connection failed; retrying', { errMessage: error.message }, 'error').catch(() => {});
        scheduleReconnect();
      }
      return null;
    })
    .finally(() => {
      connectingPromise = null;
    });

  return connectingPromise;
};

export const ensureDBConnected = async () => {
  if (mongoose.connection.readyState === 1) return true;
  if (!process.env.MONGO_URI || isShuttingDown) return false;
  await connectDB();
  return mongoose.connection.readyState === 1;
};

/**
 * Safely retries idempotent read operations on transient MongoDB network/topology errors.
 * Never use for non-idempotent writes.
 */
export const withReadRetry = async (fn, retries = 1) => {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const isTransient =
        err?.name === 'MongoNetworkError' ||
        err?.name === 'MongoServerSelectionError' ||
        /ECONNRESET|ETIMEDOUT|topology was destroyed/i.test(err?.message || '');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await ensureDBConnected();
      await new Promise((r) => setTimeout(r, 300 + Math.floor(Math.random() * 200)));
    }
  }
  throw lastErr;
};

export const closeDB = async () => {
  isShuttingDown = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    logger.info('MongoDB connection closed gracefully');
  }
};

export const _resetDBStateForTest = () => {
  connectingPromise = null;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  retryDelayMs = 3000;
  isShuttingDown = false;
};

export default connectDB;
