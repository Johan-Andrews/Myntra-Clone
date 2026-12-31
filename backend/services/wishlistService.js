const Wishlist = require("../models/Wishlist");
const Product = require("../models/Product");
const { notFound } = require("../utils/errors");

let cacheInvalidator = null;
function setRecommendationCacheInvalidator(fn) {
  cacheInvalidator = fn;
}

function recomputePopularityExpr() {
  return {
    $add: [
      "$viewsCount",
      { $multiply: ["$wishlistCount", 3] },
      { $multiply: ["$purchaseCount", 5] },
    ],
  };
}

async function addToWishlist(userId, productId) {
  const product = await Product.findById(productId);
  if (!product || product.isActive === false) {
    throw notFound("Product not found", "PRODUCT_NOT_FOUND");
  }

  const existing = await Wishlist.findOne({ userId, productId });
  if (existing) {
    return existing;
  }

  const item = await Wishlist.create({ userId, productId });
  await Product.updateOne({ _id: productId }, [
    { $set: { wishlistCount: { $add: ["$wishlistCount", 1] } } },
    { $set: { popularityScore: recomputePopularityExpr() } },
  ]);

  if (cacheInvalidator) {
    cacheInvalidator(String(userId));
  }
  return item;
}

async function listWishlist(userId) {
  const items = await Wishlist.find({ userId })
    .sort({ createdAt: -1 })
    .populate("productId");
  return items.filter((item) => item.productId && item.productId.isActive !== false);
}

async function removeFromWishlist(userId, itemId) {
  const removed = await Wishlist.findOneAndDelete({ _id: itemId, userId });
  if (!removed) {
    throw notFound("Wishlist item not found", "WISHLIST_ITEM_NOT_FOUND");
  }

  await Product.updateOne({ _id: removed.productId }, [
    {
      $set: {
        wishlistCount: { $max: [0, { $subtract: ["$wishlistCount", 1] }] },
      },
    },
    { $set: { popularityScore: recomputePopularityExpr() } },
  ]);

  if (cacheInvalidator) {
    cacheInvalidator(String(userId));
  }
  return removed;
}

module.exports = {
  addToWishlist,
  listWishlist,
  removeFromWishlist,
  setRecommendationCacheInvalidator,
};
