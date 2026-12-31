const crypto = require("crypto");
const Bag = require("../models/Bag");
const Product = require("../models/Product");
const IdempotencyKey = require("../models/IdempotencyKey");
const { badRequest, conflict, notFound } = require("../utils/errors");

let cacheInvalidator = null;
let cartAbandonmentHook = null;

function setCartRecommendationInvalidator(fn) {
  cacheInvalidator = fn;
}

function setCartAbandonmentHook(fn) {
  cartAbandonmentHook = fn;
}

function toPaise(rupees) {
  return Math.round(Number(rupees || 0) * 100);
}

function hashPayload(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function computeSummaryPaise(enrichedActiveItems) {
  const subtotalPaise = enrichedActiveItems.reduce(
    (sum, item) => sum + item.currentPricePaise * item.quantity,
    0
  );
  const shippingPaise = subtotalPaise === 0 || subtotalPaise >= 99900 ? 0 : 9900;
  const taxPaise = Math.round(subtotalPaise * 0.05);
  const totalPaise = subtotalPaise + shippingPaise + taxPaise;

  return {
    subtotalPaise,
    shippingPaise,
    taxPaise,
    totalPaise,
    subtotal: subtotalPaise / 100,
    shipping: shippingPaise / 100,
    tax: taxPaise / 100,
    total: totalPaise / 100,
  };
}

function enrichCartItem(doc) {
  const product = doc.productId;
  const currentPricePaise = product ? toPaise(product.price) : doc.priceAtAddPaise;
  const oldPricePaise = doc.priceAtAddPaise;
  const isDiscontinued = !product || product.isActive === false;
  const stock = product ? Number(product.stock ?? 0) : 0;

  let availabilityStatus = "available";
  if (isDiscontinued) {
    availabilityStatus = "discontinued";
  } else if (stock <= 0) {
    availabilityStatus = "out_of_stock";
  } else if (stock < doc.quantity) {
    availabilityStatus = "insufficient_stock";
  }

  const priceChanged = !isDiscontinued && currentPricePaise !== oldPricePaise;

  return {
    _id: doc._id,
    userId: doc.userId,
    productId: product || doc.productId,
    size: doc.size,
    quantity: doc.quantity,
    state: doc.state,
    version: doc.version,
    priceAtAddPaise: oldPricePaise,
    priceAtAdd: oldPricePaise / 100,
    currentPricePaise,
    currentPrice: currentPricePaise / 100,
    priceChanged,
    availabilityStatus,
    availableStock: stock,
    isBlocked: availabilityStatus !== "available",
  };
}

async function getCart(userId) {
  const docs = await Bag.find({ userId })
    .sort({ createdAt: -1 })
    .populate("productId")
    .lean();

  const enriched = docs.map(enrichCartItem);
  const activeItems = enriched.filter((item) => item.state === "active");
  const savedItems = enriched.filter((item) => item.state === "saved");

  const blockingItems = activeItems.filter((item) => item.isBlocked);
  const priceChanges = activeItems
    .filter((item) => item.priceChanged)
    .map((item) => ({
      itemId: item._id,
      productId: item.productId?._id || item.productId,
      name: item.productId?.name || "Product",
      oldPricePaise: item.priceAtAddPaise,
      newPricePaise: item.currentPricePaise,
      oldPrice: item.priceAtAdd,
      newPrice: item.currentPrice,
    }));

  const totals = computeSummaryPaise(activeItems);

  return {
    activeItems,
    savedItems,
    items: activeItems,
    summary: {
      ...totals,
      activeCount: activeItems.length,
      savedCount: savedItems.length,
      hasBlockingIssues: blockingItems.length > 0,
      blockingItems,
      hasPriceChanges: priceChanges.length > 0,
      priceChanges,
    },
  };
}

async function claimIdempotency(userId, scope, key, payload) {
  if (!key || !String(key).trim()) {
    throw badRequest("Idempotency-Key header is required", "IDEMPOTENCY_KEY_REQUIRED");
  }
  const requestHash = hashPayload(payload);

  try {
    const record = await IdempotencyKey.create({
      userId,
      scope,
      key: String(key).trim(),
      requestHash,
      status: "processing",
    });
    return { hit: false, record };
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await IdempotencyKey.findOne({
        userId,
        scope,
        key: String(key).trim(),
      }).lean();

      if (!existing) {
        throw conflict("Idempotency conflict, please retry", "IDEMPOTENCY_CONFLICT");
      }
      if (existing.requestHash !== requestHash) {
        throw conflict(
          "Idempotency-Key reused with different request parameters",
          "IDEMPOTENCY_KEY_MISMATCH"
        );
      }
      if (existing.status === "completed") {
        return {
          hit: true,
          status: existing.responseStatus || 200,
          body: existing.responseBody,
        };
      }
      throw conflict("Duplicate request currently in progress", "IDEMPOTENCY_IN_PROGRESS");
    }
    throw err;
  }
}

async function completeIdempotency(recordId, responseStatus, responseBody) {
  if (!recordId) return;
  await IdempotencyKey.updateOne(
    { _id: recordId },
    {
      $set: {
        status: "completed",
        responseStatus,
        responseBody,
      },
    }
  );
}

async function releaseIdempotency(recordId) {
  if (!recordId) return;
  await IdempotencyKey.deleteOne({ _id: recordId, status: "processing" });
}

async function addToCart(userId, { productId, size, quantity = 1 }, idempotencyKey) {
  const claim = await claimIdempotency(userId, "cart_add", idempotencyKey, {
    productId,
    size,
    quantity,
  });
  if (claim.hit) {
    return { status: claim.status, body: claim.body };
  }

  try {
    const product = await Product.findById(productId).lean();
    if (!product || product.isActive === false) {
      throw notFound("Product is no longer available", "PRODUCT_UNAVAILABLE");
    }

    const existing = await Bag.findOne({ userId, productId, size });
    const nextQty = existing
      ? (existing.state === "saved" ? quantity : existing.quantity + quantity)
      : quantity;

    if (product.stock < nextQty) {
      throw conflict(
        `Only ${product.stock} unit(s) available in stock`,
        "INSUFFICIENT_STOCK",
        { availableStock: product.stock }
      );
    }

    const currentPricePaise = toPaise(product.price);
    let item;
    if (existing) {
      item = await Bag.findOneAndUpdate(
        { _id: existing._id, version: existing.version },
        {
          $set: {
            quantity: nextQty,
            state: "active",
            priceAtAddPaise: currentPricePaise,
          },
          $inc: { version: 1 },
        },
        { new: true }
      ).populate("productId");
    } else {
      const created = await Bag.create({
        userId,
        productId,
        size,
        quantity: nextQty,
        state: "active",
        priceAtAddPaise: currentPricePaise,
        version: 1,
      });
      item = await Bag.findById(created._id).populate("productId");
    }

    if (cacheInvalidator) cacheInvalidator(String(userId));
    if (cartAbandonmentHook) await cartAbandonmentHook.scheduleForUser(userId);

    const body = enrichCartItem(item.toObject ? item.toObject() : item);
    await completeIdempotency(claim.record._id, 200, body);
    return { status: 200, body };
  } catch (err) {
    await releaseIdempotency(claim.record._id);
    throw err;
  }
}

async function fetchLatestEnrichedItem(userId, itemId) {
  const latest = await Bag.findOne({ _id: itemId, userId }).populate("productId").lean();
  return latest ? enrichCartItem(latest) : null;
}

async function updateQuantity(userId, itemId, { quantity, version }) {
  const existing = await Bag.findOne({ _id: itemId, userId }).populate("productId");
  if (!existing) {
    throw notFound("Cart item not found", "CART_ITEM_NOT_FOUND");
  }
  if (existing.version !== version) {
    throw conflict("Cart item was modified on another session", "VERSION_CONFLICT", {
      latestItem: enrichCartItem(existing.toObject()),
    });
  }

  const product = existing.productId;
  if (!product || product.isActive === false) {
    throw conflict("Product is discontinued and cannot be updated", "PRODUCT_DISCONTINUED", {
      latestItem: enrichCartItem(existing.toObject()),
    });
  }
  if (product.stock < quantity) {
    throw conflict(`Only ${product.stock} unit(s) available in stock`, "INSUFFICIENT_STOCK", {
      availableStock: product.stock,
      latestItem: enrichCartItem(existing.toObject()),
    });
  }

  const updated = await Bag.findOneAndUpdate(
    { _id: itemId, userId, version },
    { $set: { quantity }, $inc: { version: 1 } },
    { new: true }
  ).populate("productId");

  if (!updated) {
    const latestItem = await fetchLatestEnrichedItem(userId, itemId);
    throw conflict("Cart item was modified concurrently", "VERSION_CONFLICT", { latestItem });
  }

  if (cartAbandonmentHook) await cartAbandonmentHook.scheduleForUser(userId);
  return enrichCartItem(updated.toObject());
}

async function setItemState(userId, itemId, targetState, version) {
  const existing = await Bag.findOne({ _id: itemId, userId }).populate("productId");
  if (!existing) {
    throw notFound("Cart item not found", "CART_ITEM_NOT_FOUND");
  }
  if (existing.version !== version) {
    throw conflict("Cart item was modified concurrently", "VERSION_CONFLICT", {
      latestItem: enrichCartItem(existing.toObject()),
    });
  }

  if (targetState === "active") {
    const product = existing.productId;
    if (!product || product.isActive === false) {
      throw conflict("Discontinued products cannot be moved to cart", "PRODUCT_DISCONTINUED", {
        latestItem: enrichCartItem(existing.toObject()),
      });
    }
    if (product.stock < existing.quantity) {
      throw conflict(
        `Only ${product.stock} unit(s) available in stock`,
        "INSUFFICIENT_STOCK",
        { latestItem: enrichCartItem(existing.toObject()) }
      );
    }
  }

  const updated = await Bag.findOneAndUpdate(
    { _id: itemId, userId, version },
    {
      $set: {
        state: targetState,
        ...(targetState === "active" && existing.productId
          ? { priceAtAddPaise: toPaise(existing.productId.price) }
          : {}),
      },
      $inc: { version: 1 },
    },
    { new: true }
  ).populate("productId");

  if (!updated) {
    const latestItem = await fetchLatestEnrichedItem(userId, itemId);
    throw conflict("Cart item was modified concurrently", "VERSION_CONFLICT", { latestItem });
  }

  if (cacheInvalidator) cacheInvalidator(String(userId));
  if (cartAbandonmentHook) {
    const activeCount = await Bag.countDocuments({ userId, state: "active" });
    if (activeCount === 0) {
      await cartAbandonmentHook.cancelForUser(userId);
    } else {
      await cartAbandonmentHook.scheduleForUser(userId);
    }
  }

  return enrichCartItem(updated.toObject());
}

async function removeCartItem(userId, itemId, version) {
  const filter = version !== undefined ? { _id: itemId, userId, version } : { _id: itemId, userId };
  const deleted = await Bag.findOneAndDelete(filter);

  if (!deleted) {
    if (version !== undefined) {
      const latestItem = await fetchLatestEnrichedItem(userId, itemId);
      if (latestItem) {
        throw conflict("Cart item was modified concurrently", "VERSION_CONFLICT", { latestItem });
      }
    }
    throw notFound("Cart item not found", "CART_ITEM_NOT_FOUND");
  }

  if (cacheInvalidator) cacheInvalidator(String(userId));
  if (cartAbandonmentHook) {
    const activeCount = await Bag.countDocuments({ userId, state: "active" });
    if (activeCount === 0) {
      await cartAbandonmentHook.cancelForUser(userId);
    }
  }

  return { removed: true, itemId };
}

async function validateCartForCheckout(userId) {
  const cart = await getCart(userId);
  const valid =
    cart.activeItems.length > 0 &&
    !cart.summary.hasBlockingIssues &&
    !cart.summary.hasPriceChanges;

  return {
    valid,
    activeCount: cart.activeItems.length,
    blockingItems: cart.summary.blockingItems,
    priceChanges: cart.summary.priceChanges,
    summary: cart.summary,
  };
}

module.exports = {
  toPaise,
  computeSummaryPaise,
  getCart,
  addToCart,
  updateQuantity,
  setItemState,
  removeCartItem,
  validateCartForCheckout,
  claimIdempotency,
  completeIdempotency,
  releaseIdempotency,
  setCartRecommendationInvalidator,
  setCartAbandonmentHook,
};
