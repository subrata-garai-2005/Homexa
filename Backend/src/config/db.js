import mongoose from 'mongoose';

let connectingPromise = null;
let retryTimer = null;
let retryDelayMs = 3000;

const scheduleReconnect = () => {
  if (retryTimer || !process.env.MONGO_URI) return;
  if (process.env.NODE_ENV !== 'production') return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDB();
  }, retryDelayMs);
  retryDelayMs = Math.min(retryDelayMs * 2, 30000);
};

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    console.warn('⚠️  MONGO_URI is not set in environment variables.');
    return null;
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  connectingPromise = mongoose
    .connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10
    })
    .then((conn) => {
      retryDelayMs = 3000;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      console.log(`MongoDB Connected: ${conn.connection.host}`);
      return conn;
    })
    .catch((error) => {
      console.error(`MongoDB Connection Error: ${error.message}`);
      if (process.env.NODE_ENV === 'production') {
        console.error(`⚠️  MongoDB connection failed. Retrying in ${retryDelayMs / 1000}s...`);
        scheduleReconnect();
      } else {
        console.log('⚠️  Running without DB - check your MONGO_URI in .env');
      }
      return null;
    })
    .finally(() => {
      connectingPromise = null;
    });

  return connectingPromise;
};

mongoose.connection.on('disconnected', () => {
  if (process.env.NODE_ENV === 'production') {
    console.warn('⚠️  MongoDB disconnected. Scheduling reconnect...');
    scheduleReconnect();
  }
});

export const ensureDBConnected = async () => {
  if (mongoose.connection.readyState === 1) return true;
  if (!process.env.MONGO_URI) return false;
  await connectDB();
  return mongoose.connection.readyState === 1;
};

export default connectDB;
