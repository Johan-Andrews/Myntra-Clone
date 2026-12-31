const mongoose = require("mongoose");
const { env } = require("./env");

// Cache connection on globalThis so warm Vercel serverless invocations reuse the socket pool.
const globalCache = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = globalCache;

async function connectDB(uriOverride) {
  const uri = uriOverride || env.MONGO_URI || process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required");
  }

  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((mongooseInstance) => mongooseInstance)
      .catch((err) => {
        globalCache.promise = null;
        throw err;
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
}

function resetDBCache() {
  globalCache.conn = null;
  globalCache.promise = null;
}

module.exports = { connectDB, resetDBCache };
