const mongoose = require("mongoose");
const BrowsingHistory = require("../models/BrowsingHistory");
const Product = require("../models/Product");
const Wishlist = require("../models/Wishlist");
const Bag = require("../models/Bag");
const { env } = require("../config/env");
const config = require("../config/recommendationWeights");
const { setBrowsingHistoryHook } = require("./recentlyViewedService");
const { setRecommendationCacheInvalidator } = require("./wishlistService");
const { setCartRecommendationInvalidator } = require("./cartService");
const { setOrderHooks } = require("./orderService");

// Short-TTL per-user in-memory LRU-bounded cache, invalidated on wishlist/cart/history writes.
const recommendationCache = new Map();
const MAX_CACHE_ENTRIES = 1000;

function invalidateUserCache(userId) {
  if (!userId) return;
  const prefix = `${String(userId)}:`;
  for (const key of recommendationCache.keys()) {
    if (key.startsWith(prefix)) {
      recommendationCache.delete(key);
    }
  }
}

function clearAllRecommendationCache() {
  recommendationCache.clear();
}

function computeExpiryDate(baseDate = new Date()) {
  const ttlDays = env.BROWSING_HISTORY_TTL_DAYS || 90;
  return new Date(baseDate.getTime() + ttlDays * 24 * 60 * 60 * 1000);
}

async function recordBrowsingHistory(userId, product, viewedAt = new Date()) {
  if (!userId || !product?._id) return;
  const category = product.category || "General";
  const expiresAt = computeExpiryDate(viewedAt);

  try {
    await BrowsingHistory.findOneAndUpdate(
      { userId, productId: product._id },
      {
        $max: { viewedAt, expiresAt },
        $set: { category },
        $setOnInsert: { userId, productId: product._id },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err && err.code === 11000) {
      await BrowsingHistory.updateOne(
        { userId, productId: product._id },
        { $max: { viewedAt, expiresAt }, $set: { category } }
      );
    } else {
      throw err;
    }
  }

  // Enforce 50-item cap per user (separate from the 20-item RecentlyViewed list)
  const overflow = await BrowsingHistory.find({ userId })
    .sort({ viewedAt: -1, _id: -1 })
    .skip(config.limits.maxBrowsingHistoryPerUser)
    .select("_id")
    .lean();

  if (overflow.length > 0) {
    await BrowsingHistory.deleteMany({ _id: { $in: overflow.map((d) => d._id) } });
  }

  invalidateUserCache(userId);
}

// Wire hooks so browsing, wishlist, cart, and orders automatically maintain history & invalidate cache
setBrowsingHistoryHook(recordBrowsingHistory);
setRecommendationCacheInvalidator(invalidateUserCache);
setCartRecommendationInvalidator(invalidateUserCache);
setOrderHooks({ onInvalidateRecommendations: invalidateUserCache });

const PRODUCT_PROJECTION =
  "_id name brand price discount images category subcategory stock isActive popularityScore";

function buildDiversityList(scoredCandidates, limit, maxPerCategory) {
  const result = [];
  const categoryCounts = new Map();
  const deferred = [];

  for (const entry of scoredCandidates) {
    if (result.length >= limit) break;
    const cat = entry.product.category || "General";
    const count = categoryCounts.get(cat) || 0;
    if (count < maxPerCategory) {
      result.push(entry);
      categoryCounts.set(cat, count + 1);
    } else {
      deferred.push(entry);
    }
  }

  // Backfill if strict diversity left fewer than `limit` items
  for (const entry of deferred) {
    if (result.length >= limit) break;
    result.push(entry);
  }

  return result;
}

async function getRecommendations({ userId = null, productId = null, limit = config.limits.defaultResultLimit } = {}) {
  const clampedLimit = Math.min(Math.max(Number(limit) || 12, 1), config.limits.maxResultLimit);
  const cacheKey = `${userId ? String(userId) : "guest"}:${productId ? String(productId) : "home"}:${clampedLimit}`;

  const cached = recommendationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      items: cached.items,
      meta: { ...cached.meta, cached: true },
    };
  }

  // Query Group 1 (fixed parallel queries): user history, wishlist, cart exclusions, current product
  const [historyDocs, wishlistDocs, cartDocs, currentProduct] = await Promise.all([
    userId
      ? BrowsingHistory.find({ userId })
          .sort({ viewedAt: -1 })
          .limit(config.limits.maxBrowsingHistoryPerUser)
          .select("productId category viewedAt")
          .lean()
      : Promise.resolve([]),
    userId
      ? Wishlist.find({ userId }).limit(50).select("productId").lean()
      : Promise.resolve([]),
    userId
      ? Bag.find({ userId }).select("productId").lean()
      : Promise.resolve([]),
    productId && mongoose.isValidObjectId(productId)
      ? Product.findById(productId).select("_id category subcategory").lean()
      : Promise.resolve(null),
  ]);

  const excludedSet = new Set();
  if (currentProduct?._id) excludedSet.add(String(currentProduct._id));
  for (const c of cartDocs) {
    if (c.productId) excludedSet.add(String(c.productId));
  }
  const excludedObjectIds = Array.from(excludedSet).map((id) => new mongoose.Types.ObjectId(id));

  // Derive top categories and recency weights from browsing history + current product
  const nowMs = Date.now();
  const halfLifeMs = config.limits.recencyHalfLifeDays * 24 * 60 * 60 * 1000;
  const categoryScoreMap = new Map();
  const viewedProductRecency = new Map();

  if (currentProduct?.category) {
    categoryScoreMap.set(currentProduct.category, 1.0);
  }

  for (const h of historyDocs) {
    const ageMs = Math.max(0, nowMs - new Date(h.viewedAt).getTime());
    const recencyWeight = Math.exp(-ageMs / halfLifeMs);
    const cat = h.category || "General";
    categoryScoreMap.set(cat, (categoryScoreMap.get(cat) || 0) + recencyWeight);
    const pid = String(h.productId);
    viewedProductRecency.set(pid, Math.max(viewedProductRecency.get(pid) || 0, recencyWeight));
  }

  const maxCatRaw = Math.max(1, ...categoryScoreMap.values());
  for (const [cat, val] of categoryScoreMap.entries()) {
    categoryScoreMap.set(cat, val / maxCatRaw);
  }

  const topCategories = Array.from(categoryScoreMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, config.limits.topCategoriesCount)
    .map(([cat]) => cat);

  const seedProductIds = [
    ...wishlistDocs.map((w) => w.productId),
    ...(currentProduct?._id ? [currentProduct._id] : []),
    ...historyDocs.slice(0, 10).map((h) => h.productId),
  ].slice(0, 20);

  // Query Group 2 (fixed parallel candidate queries): top-category products, co-wishlisted IDs, popular products
  const [categoryCandidates, coWishlistAgg, popularCandidates] = await Promise.all([
    topCategories.length > 0
      ? Product.find({
          category: { $in: topCategories },
          isActive: true,
          stock: { $gt: 0 },
          _id: { $nin: excludedObjectIds },
        })
          .sort({ popularityScore: -1 })
          .limit(config.limits.perSourceCandidateCap)
          .select(PRODUCT_PROJECTION)
          .lean()
      : Promise.resolve([]),
    seedProductIds.length > 0
      ? Wishlist.aggregate([
          { $match: { productId: { $in: seedProductIds } } },
          { $limit: config.limits.coWishlistSampleUsers },
          { $group: { _id: null, peerUsers: { $addToSet: "$userId" } } },
          {
            $lookup: {
              from: "wishlists",
              let: { peers: "$peerUsers" },
              pipeline: [
                {
                  $match: {
                    $expr: { $in: ["$userId", "$$peers"] },
                    productId: { $nin: excludedObjectIds },
                  },
                },
                { $group: { _id: "$productId", overlapCount: { $sum: 1 } } },
                { $sort: { overlapCount: -1 } },
                { $limit: 60 },
              ],
              as: "coItems",
            },
          },
          { $unwind: "$coItems" },
          { $replaceRoot: { newRoot: "$coItems" } },
        ])
      : Promise.resolve([]),
    Product.find({
      isActive: true,
      stock: { $gt: 0 },
      _id: { $nin: excludedObjectIds },
    })
      .sort({ popularityScore: -1 })
      .limit(config.limits.perSourceCandidateCap)
      .select(PRODUCT_PROJECTION)
      .lean(),
  ]);

  const coOverlapMap = new Map(
    coWishlistAgg.map((row) => [String(row._id), row.overlapCount])
  );
  const coWishlistIds = coWishlistAgg
    .map((row) => row._id)
    .filter((id) => !excludedSet.has(String(id)));

  // Fetch co-wishlisted products in a single $in query (no N+1)
  const coWishlistProducts =
    coWishlistIds.length > 0
      ? await Product.find({
          _id: { $in: coWishlistIds },
          isActive: true,
          stock: { $gt: 0 },
        })
          .select(PRODUCT_PROJECTION)
          .lean()
      : [];

  // Deduplicate and cap total candidate pool at 300
  const poolMap = new Map();
  for (const prod of [...categoryCandidates, ...coWishlistProducts, ...popularCandidates]) {
    const pid = String(prod._id);
    if (excludedSet.has(pid)) continue;
    if (!poolMap.has(pid)) {
      poolMap.set(pid, prod);
    }
    if (poolMap.size >= config.limits.candidatePoolCap) break;
  }

  const candidates = Array.from(poolMap.values());
  const maxPop = Math.max(1, ...candidates.map((p) => Number(p.popularityScore || 0)));
  const maxCo = Math.max(1, ...coOverlapMap.values(), 1);
  const isColdStart = !userId || (historyDocs.length === 0 && wishlistDocs.length === 0);

  const scored = candidates.map((prod) => {
    const pid = String(prod._id);
    const catAffinity = categoryScoreMap.get(prod.category) || 0;
    const wishlistScore = (coOverlapMap.get(pid) || 0) / maxCo;
    const recencyScore =
      viewedProductRecency.get(pid) || (catAffinity > 0 ? catAffinity * 0.5 : 0);
    const popularityNorm = Number(prod.popularityScore || 0) / maxPop;

    const score = isColdStart
      ? (currentProduct?.category && prod.category === currentProduct.category ? 0.65 : 0) +
        0.35 * popularityNorm
      : config.weights.category * catAffinity +
        config.weights.wishlistOverlap * wishlistScore +
        config.weights.recencyHistory * recencyScore +
        config.weights.popularity * popularityNorm;

    return {
      product: prod,
      score: Number(score.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const diversified = buildDiversityList(
    scored,
    clampedLimit,
    // Allow same-category fill when cold-starting directly on a product page, else enforce diversity
    isColdStart && currentProduct ? Math.max(config.limits.maxPerCategory, 6) : config.limits.maxPerCategory
  );

  const items = diversified.map((entry) => ({
    ...entry.product,
    recommendationScore: entry.score,
  }));

  const meta = {
    strategy: isColdStart
      ? currentProduct
        ? "cold_start_category"
        : "cold_start_popular"
      : "personalized_hybrid",
    candidatePoolSize: candidates.length,
    cached: false,
  };

  if (recommendationCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = recommendationCache.keys().next().value;
    if (firstKey) recommendationCache.delete(firstKey);
  }
  recommendationCache.set(cacheKey, {
    items,
    meta,
    expiresAt: Date.now() + config.limits.cacheTtlMs,
  });

  return { items, meta };
}

module.exports = {
  recordBrowsingHistory,
  getRecommendations,
  invalidateUserCache,
  clearAllRecommendationCache,
};
