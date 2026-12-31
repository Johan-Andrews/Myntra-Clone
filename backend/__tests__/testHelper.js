const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { resetDBCache } = require("../config/db");

let replSet = null;

async function startTestDb() {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-jwt-secret-must-be-long-enough-12345";
  process.env.PAYMENT_WEBHOOK_SECRET = "test-webhook-secret-12345";
  process.env.JOBS_CRON_SECRET = "test-cron-secret-12345";

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri();
  process.env.MONGO_URI = uri;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  return uri;
}

async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function stopTestDb() {
  resetDBCache();
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

module.exports = { startTestDb, clearTestDb, stopTestDb };
