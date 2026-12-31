const RecentlyViewed = require("../models/RecentlyViewed");
const Product = require("../models/Product");
const { notFound } = require("../utils/errors");

const MAX_RECENTLY_VIEWED = 20;

let browsingHistoryHook = null;
function setBrowsingHistoryHook(fn) {
  browsingHistoryHook = fn;
}

function clampTimestamp(rawTimestamp, now = new Date()) {
  const parsed = rawTimestamp ? new Date(rawTimestamp) : now;
  if (Number.isNaN(parsed.getTime())) {
    return now;
  }
  return parsed.getTime() > now.getTime() ? now : parsed;
}

async function upsertMaxViewedAt(userId, productId, viewedAt) {
  try {
    await RecentlyViewed.findOneAndUpdate(
      { userId, productId },
      {
        $max: { viewedAt },
        $setOnInsert: { userId, productId },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    // Handle concurrent first-insert race on unique (userId, productId)
    if (err && err.code === 11000) {
      await RecentlyViewed.updateOne(
        { userId, productId },
        { $max: { viewedAt } }
      );
      return;
    }
    throw err;
  }
}

async function trimRecentlyViewed(userId, limit = MAX_RECENTLY_VIEWED) {
  const overflow = await RecentlyViewed.find({ userId })
    .sort({ viewedAt: -1, _id: -1 })
    .skip(limit)
    .select("_id")
    .lean();

  if (overflow.length > 0) {
    await RecentlyViewed.deleteMany({
      _id: { $in: overflow.map((doc) => doc._id) },
    });
  }
}

async function recordProductView(userId, { productId, viewedAt }) {
  const product = await Product.findById(productId)
    .select("_id isActive category")
    .lean();
  if (!product || product.isActive === false) {
    throw notFound("Product not found", "PRODUCT_NOT_FOUND");
  }

  const clamped = clampTimestamp(viewedAt);
  await upsertMaxViewedAt(userId, productId, clamped);
  await trimRecentlyViewed(userId, MAX_RECENTLY_VIEWED);

  await Product.updateOne({ _id: productId }, [
    { $set: { viewsCount: { $add: ["$viewsCount", 1] } } },
    {
      $set: {
        popularityScore: {
          $add: [
            "$viewsCount",
            { $multiply: ["$wishlistCount", 3] },
            { $multiply: ["$purchaseCount", 5] },
          ],
        },
      },
    },
  ]);

  if (browsingHistoryHook) {
    await browsingHistoryHook(userId, product, clamped);
  }

  return getRecentlyViewed(userId);
}

async function mergeRecentlyViewed(userId, items = []) {
  const now = new Date();
  const deduped = new Map();

  for (const entry of items) {
    const pid = String(entry.productId);
    const ts = clampTimestamp(entry.viewedAt, now);
    const prev = deduped.get(pid);
    if (!prev || ts.getTime() > prev.getTime()) {
      deduped.set(pid, ts);
    }
  }

  if (deduped.size > 0) {
    const productIds = Array.from(deduped.keys());
    const validProducts = await Product.find({
      _id: { $in: productIds },
      isActive: { $ne: false },
    })
      .select("_id category")
      .lean();

    const validMap = new Map(validProducts.map((p) => [String(p._id), p]));

    for (const [pid, ts] of deduped.entries()) {
      const product = validMap.get(pid);
      if (!product) continue;
      await upsertMaxViewedAt(userId, pid, ts);
      if (browsingHistoryHook) {
        await browsingHistoryHook(userId, product, ts);
      }
    }

    await trimRecentlyViewed(userId, MAX_RECENTLY_VIEWED);
  }

  return getRecentlyViewed(userId);
}

async function getRecentlyViewed(userId) {
  const docs = await RecentlyViewed.find({ userId })
    .sort({ viewedAt: -1, _id: -1 })
    .limit(MAX_RECENTLY_VIEWED)
    .populate({
      path: "productId",
      match: { isActive: { $ne: false } },
    })
    .lean();

  return docs
    .filter((doc) => doc.productId && doc.productId.isActive !== false)
    .map((doc) => ({
      _id: doc._id,
      productId: doc.productId._id,
      viewedAt: doc.viewedAt,
      product: doc.productId,
    }));
}

module.exports = {
  MAX_RECENTLY_VIEWED,
  clampTimestamp,
  recordProductView,
  mergeRecentlyViewed,
  getRecentlyViewed,
  setBrowsingHistoryHook,
};
