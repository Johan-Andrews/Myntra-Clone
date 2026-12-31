const path = require("path");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Product = require("../models/Product");
const User = require("../models/User");
const Wishlist = require("../models/Wishlist");
const BrowsingHistory = require("../models/BrowsingHistory");
const {
  getRecommendations,
  clearAllRecommendationCache,
} = require("../services/recommendationService");

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function findStage(node, targetStage) {
  if (!node || typeof node !== "object") return null;
  if (node.stage === targetStage) return node;
  if (node.inputStage) {
    const found = findStage(node.inputStage, targetStage);
    if (found) return found;
  }
  if (Array.isArray(node.inputStages)) {
    for (const child of node.inputStages) {
      const found = findStage(child, targetStage);
      if (found) return found;
    }
  }
  return null;
}

function summarizeExplain(explainResult) {
  const exec = explainResult.executionStats || {};
  const plan = explainResult.queryPlanner?.winningPlan || {};
  const ixScan = findStage(plan, "IXSCAN");
  return {
    winningStage: ixScan ? ixScan.stage : plan.stage || "UNKNOWN",
    indexName: ixScan ? ixScan.indexName : "N/A",
    nReturned: exec.nReturned,
    totalKeysExamined: exec.totalKeysExamined,
    totalDocsExamined: exec.totalDocsExamined,
    executionTimeMillis: exec.executionTimeMillis,
  };
}

async function runBenchmark() {
  if (!process.env.MONGOMS_DOWNLOAD_DIR) {
    process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(
      __dirname,
      "../node_modules/.cache/mongodb-memory-server"
    );
  }
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);

  await Promise.all([
    Product.syncIndexes(),
    Wishlist.syncIndexes(),
    BrowsingHistory.syncIndexes(),
  ]);

  const categories = ["Men", "Women", "Kids", "Beauty", "Footwear", "Accessories"];
  const productDocs = [];
  for (let i = 0; i < 1200; i++) {
    const cat = categories[i % categories.length];
    productDocs.push({
      name: `Benchmark Item ${i}`,
      brand: `Brand-${i % 25}`,
      price: 499 + (i % 20) * 100,
      category: cat,
      subcategory: "Standard",
      stock: 25,
      isActive: true,
      popularityScore: Math.floor(Math.random() * 1000),
      images: ["https://example.com/item.jpg"],
    });
  }
  const products = await Product.insertMany(productDocs);

  const users = await User.insertMany(
    Array.from({ length: 50 }, (_, idx) => ({
      fullName: `Bench User ${idx}`,
      email: `bench${idx}@example.com`,
      password: "hashed-password",
    }))
  );

  const targetUser = users[0];
  await BrowsingHistory.insertMany(
    Array.from({ length: 40 }, (_, i) => ({
      userId: targetUser._id,
      productId: products[i]._id,
      category: products[i].category,
      viewedAt: new Date(Date.now() - i * 3600_000),
      expiresAt: new Date(Date.now() + 90 * 86400_000),
    }))
  );

  const wishlistRows = [];
  for (let u = 0; u < users.length; u++) {
    for (let p = 0; p < 10; p++) {
      wishlistRows.push({
        userId: users[u]._id,
        productId: products[(u * 3 + p) % 100]._id,
      });
    }
  }
  await Wishlist.insertMany(wishlistRows);

  const productExplain = await Product.find({
    category: { $in: ["Men", "Women", "Footwear"] },
    isActive: true,
    stock: { $gt: 0 },
  })
    .sort({ popularityScore: -1 })
    .limit(120)
    .explain("executionStats");

  const historyExplain = await BrowsingHistory.find({ userId: targetUser._id })
    .sort({ viewedAt: -1 })
    .limit(50)
    .explain("executionStats");

  // Warmup
  await getRecommendations({ userId: targetUser._id, limit: 12 });

  const uncachedTimings = [];
  for (let i = 0; i < 40; i++) {
    clearAllRecommendationCache();
    const start = process.hrtime.bigint();
    await getRecommendations({
      userId: targetUser._id,
      productId: products[i % 10]._id,
      limit: 12,
    });
    uncachedTimings.push(Number(process.hrtime.bigint() - start) / 1e6);
  }

  const cachedTimings = [];
  await getRecommendations({ userId: targetUser._id, productId: products[0]._id, limit: 12 });
  for (let i = 0; i < 100; i++) {
    const start = process.hrtime.bigint();
    await getRecommendations({
      userId: targetUser._id,
      productId: products[0]._id,
      limit: 12,
    });
    cachedTimings.push(Number(process.hrtime.bigint() - start) / 1e6);
  }

  uncachedTimings.sort((a, b) => a - b);
  cachedTimings.sort((a, b) => a - b);

  const report = {
    environment: {
      node: process.version,
      platform: process.platform,
      database: "MongoMemoryReplSet (WiredTiger)",
    },
    dataset: {
      products: products.length,
      users: users.length,
      wishlistEntries: wishlistRows.length,
      browsingHistoryEntriesForUser: 40,
    },
    uncachedMs: {
      runs: uncachedTimings.length,
      p50: Number(percentile(uncachedTimings, 50).toFixed(2)),
      p95: Number(percentile(uncachedTimings, 95).toFixed(2)),
    },
    cachedMs: {
      runs: cachedTimings.length,
      p50: Number(percentile(cachedTimings, 50).toFixed(2)),
      p95: Number(percentile(cachedTimings, 95).toFixed(2)),
    },
    explain: {
      productCandidateQuery: summarizeExplain(productExplain),
      browsingHistoryQuery: summarizeExplain(historyExplain),
    },
  };

  console.log(JSON.stringify(report, null, 2));

  await mongoose.disconnect();
  await replSet.stop();
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
