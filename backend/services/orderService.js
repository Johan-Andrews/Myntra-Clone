const mongoose = require("mongoose");
const Bag = require("../models/Bag");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { badRequest, conflict } = require("../utils/errors");
const {
  toPaise,
  computeSummaryPaise,
  claimIdempotency,
  completeIdempotency,
  releaseIdempotency,
} = require("./cartService");

let transactionRecorderHook = null;
let orderNotificationHook = null;
let cartAbandonmentCancelHook = null;
let recommendationInvalidator = null;

function setOrderHooks({
  onTransactionRecord,
  onOrderCreatedNotification,
  onCartCheckedOut,
  onInvalidateRecommendations,
}) {
  if (onTransactionRecord) transactionRecorderHook = onTransactionRecord;
  if (onOrderCreatedNotification) orderNotificationHook = onOrderCreatedNotification;
  if (onCartCheckedOut) cartAbandonmentCancelHook = onCartCheckedOut;
  if (onInvalidateRecommendations) recommendationInvalidator = onInvalidateRecommendations;
}

function generateRandomTracking() {
  const carriers = ["Delhivery", "Bluedart", "Ecom Express", "XpressBees"];
  const statusOptions = ["Processing", "Shipped", "In Transit"];
  const locations = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune"];
  const randomCarrier = carriers[Math.floor(Math.random() * carriers.length)];
  const randomStatus = statusOptions[Math.floor(Math.random() * statusOptions.length)];
  const randomLocation = locations[Math.floor(Math.random() * locations.length)];

  return {
    number: "TRK" + Math.floor(1000000 + Math.random() * 9000000),
    carrier: randomCarrier,
    estimatedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    currentLocation: randomLocation,
    status: randomStatus,
    timeline: [
      {
        status: "Order placed",
        location: "Warehouse",
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Concurrency-safe transactional checkout:
 * 1. Reads only ACTIVE cart items (saved items stay untouched).
 * 2. Rechecks availability, stock, and price changes; rejects price changes unless confirmed.
 * 3. Conditionally decrements stock (`stock >= quantity`) inside the MongoDB transaction.
 * 4. Creates the Order and deletes ONLY active cart items.
 * 5. Payment failure inside/after reservation restores reserved stock and records failure cleanly.
 */
async function checkout(
  userId,
  {
    shippingAddress,
    paymentMethod = "CARD",
    confirmPriceChanges = false,
    simulatePaymentFailure = false,
  },
  idempotencyKey
) {
  const effectiveKey =
    idempotencyKey || `auto-checkout-${userId}-${Date.now()}-${Math.random()}`;
  let claim = null;
  if (idempotencyKey) {
    claim = await claimIdempotency(userId, "checkout", effectiveKey, {
      shippingAddress,
      paymentMethod,
      confirmPriceChanges,
      simulatePaymentFailure,
    });
    if (claim.hit) {
      return { status: claim.status, body: claim.body };
    }
  }

  const session = await mongoose.startSession();
  let createdOrder = null;
  let totalPaise = 0;

  try {
    await session.withTransaction(async () => {
      const activeItems = await Bag.find({ userId, state: "active" })
        .session(session)
        .lean();

      if (activeItems.length === 0) {
        throw badRequest("No active items in the bag", "EMPTY_CART");
      }

      const productIds = activeItems.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds } })
        .session(session)
        .lean();
      const productMap = new Map(products.map((p) => [String(p._id), p]));

      const blockingItems = [];
      const priceChanges = [];
      const lineItems = [];

      for (const item of activeItems) {
        const product = productMap.get(String(item.productId));
        if (!product || product.isActive === false) {
          blockingItems.push({
            itemId: item._id,
            productId: item.productId,
            reason: "discontinued",
          });
          continue;
        }
        if (product.stock < item.quantity) {
          blockingItems.push({
            itemId: item._id,
            productId: product._id,
            name: product.name,
            reason: product.stock <= 0 ? "out_of_stock" : "insufficient_stock",
            availableStock: product.stock,
          });
          continue;
        }

        const currentPricePaise = toPaise(product.price);
        if (currentPricePaise !== item.priceAtAddPaise) {
          priceChanges.push({
            itemId: item._id,
            productId: product._id,
            name: product.name,
            oldPricePaise: item.priceAtAddPaise,
            newPricePaise: currentPricePaise,
            oldPrice: item.priceAtAddPaise / 100,
            newPrice: currentPricePaise / 100,
          });
        }

        lineItems.push({
          productId: product._id,
          size: item.size,
          price: currentPricePaise / 100,
          pricePaise: currentPricePaise,
          currentPricePaise,
          quantity: item.quantity,
        });
      }

      if (blockingItems.length > 0) {
        throw conflict(
          "Some active items are out of stock or discontinued. Remove or save them for later before checkout.",
          "BLOCKED_ITEMS",
          { blockingItems }
        );
      }

      if (priceChanges.length > 0 && !confirmPriceChanges) {
        throw conflict(
          "Prices changed since you added items to your bag. Confirm updated prices to continue.",
          "PRICE_CHANGED",
          { priceChanges }
        );
      }

      // Conditional atomic stock decrement inside transaction
      for (const line of lineItems) {
        const decremented = await Product.findOneAndUpdate(
          {
            _id: line.productId,
            isActive: true,
            stock: { $gte: line.quantity },
          },
          [
            {
              $set: {
                stock: { $subtract: ["$stock", line.quantity] },
                purchaseCount: { $add: ["$purchaseCount", line.quantity] },
              },
            },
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
          ],
          { session, new: true }
        );

        if (!decremented) {
          throw conflict(
            "One or more items just ran out of stock. Please review your bag.",
            "INSUFFICIENT_STOCK"
          );
        }
      }

      const totals = computeSummaryPaise(lineItems);
      totalPaise = totals.totalPaise;

      // Simulated/gateway payment failure inside transaction automatically rolls back stock & bag deletion
      if (simulatePaymentFailure) {
        throw conflict("Payment authorization failed; reserved stock released.", "PAYMENT_FAILED");
      }

      const [orderDoc] = await Order.create(
        [
          {
            userId,
            date: new Date().toISOString(),
            status: "Processing",
            paymentStatus: "paid",
            items: lineItems.map((l) => ({
              productId: l.productId,
              size: l.size,
              price: l.price,
              pricePaise: l.pricePaise,
              quantity: l.quantity,
            })),
            subtotalPaise: totals.subtotalPaise,
            shippingPaise: totals.shippingPaise,
            taxPaise: totals.taxPaise,
            totalPaise: totals.totalPaise,
            total: totals.total,
            shippingAddress,
            paymentMethod,
            tracking: generateRandomTracking(),
          },
        ],
        { session }
      );

      // Remove ONLY active items; saved items remain untouched
      await Bag.deleteMany({ userId, state: "active" }, { session });

      let transaction = null;
      if (transactionRecorderHook) {
        transaction = await transactionRecorderHook(
          {
            userId,
            orderId: orderDoc._id,
            amountPaise: totalPaise,
            mode: paymentMethod,
            status: "success",
          },
          { session }
        );
      }

      createdOrder = {
        order: orderDoc.toObject(),
        transaction,
      };
    });

    if (recommendationInvalidator) recommendationInvalidator(String(userId));
    if (cartAbandonmentCancelHook) await cartAbandonmentCancelHook(userId);
    if (orderNotificationHook && createdOrder?.order) {
      await orderNotificationHook(userId, createdOrder.order);
    }

    const body = {
      message: "Order placed successfully",
      order: createdOrder.order,
      transaction: createdOrder.transaction,
    };

    if (claim) {
      await completeIdempotency(claim.record._id, 201, body);
    }
    return { status: 201, body };
  } catch (err) {
    if (claim) {
      await releaseIdempotency(claim.record._id);
    }
    // If simulated payment failure occurred, also optionally record failed transaction outside aborted tx
    if (err && err.code === "PAYMENT_FAILED" && transactionRecorderHook) {
      await transactionRecorderHook({
        userId,
        orderId: null,
        amountPaise: totalPaise,
        mode: paymentMethod,
        status: "failed",
      }).catch(() => {});
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function listOrdersForUser(userId) {
  return Order.find({ userId })
    .sort({ createdAt: -1 })
    .populate("items.productId")
    .lean();
}

module.exports = {
  checkout,
  listOrdersForUser,
  setOrderHooks,
};
