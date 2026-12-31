const DeviceToken = require("../models/DeviceToken");
const NotificationJob = require("../models/NotificationJob");
const Order = require("../models/Order");
const { env } = require("../config/env");
const pushProvider = require("./pushProvider");
const { setCartAbandonmentHook } = require("./cartService");
const { setOrderHooks } = require("./orderService");
const { notFound } = require("../utils/errors");

const MAX_ATTEMPTS = 5;
const LEASE_MS = 60 * 1000;
const RECEIPT_DELAY_MS = 15 * 60 * 1000;
const BATCH_LIMIT = 100;

function runInBackground(req, promise) {
  if (req && typeof req.waitUntil === "function") {
    req.waitUntil(promise);
    return;
  }
  Promise.resolve(promise).catch((err) => {
    console.warn("Background notification task error:", err?.message || err);
  });
}

function isWithinQuietHours(date = new Date()) {
  const start = env.PUSH_QUIET_HOURS_START;
  const end = env.PUSH_QUIET_HOURS_END;
  const hour = date.getUTCHours();
  if (start === end) return false;
  if (start < end) {
    return hour >= start && hour < end;
  }
  return hour >= start || hour < end;
}

function nextActiveWindowStart(date = new Date()) {
  const end = env.PUSH_QUIET_HOURS_END;
  const next = new Date(date);
  next.setUTCMinutes(0, 0, 0);
  if (date.getUTCHours() >= end) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  next.setUTCHours(end, 0, 0, 0);
  return next;
}

function computeBackoffMs(attempts, jitterFn = Math.random) {
  const baseMs = 30 * 1000;
  const exp = baseMs * Math.pow(2, Math.max(0, attempts - 1));
  const jitter = Math.floor(jitterFn() * 5000);
  return exp + jitter;
}

async function registerDeviceToken(userId, { token, platform, subscription = null }) {
  const doc = await DeviceToken.findOneAndUpdate(
    { token },
    {
      $set: {
        userId,
        platform,
        subscription,
        lastSeenAt: new Date(),
        active: true,
      },
    },
    { upsert: true, new: true }
  ).lean();

  return doc;
}

async function unbindDeviceToken(userId, token) {
  await DeviceToken.updateOne({ userId, token }, { $set: { active: false } });
  return { unbound: true };
}

async function enqueueJob({ userId, type, payload, runAt = new Date(), dedupeKey }) {
  try {
    const job = await NotificationJob.findOneAndUpdate(
      { dedupeKey },
      {
        $setOnInsert: {
          userId,
          type,
          payload,
          runAt,
          nextAttemptAt: runAt,
          status: "pending",
          attempts: 0,
          lockedUntil: null,
          dedupeKey,
        },
      },
      { upsert: true, new: true }
    );
    return job;
  } catch (err) {
    if (err && err.code === 11000) {
      return NotificationJob.findOne({ dedupeKey });
    }
    throw err;
  }
}

async function enqueueOrderUpdate(userId, order, statusLabel) {
  const orderId = String(order._id);
  const label = statusLabel || order.status || "Processing";
  return enqueueJob({
    userId,
    type: "order_update",
    payload: {
      title: `Order ${label}`,
      body: `Order #${orderId.slice(-8).toUpperCase()} is now ${label}.`,
      data: { url: "/orders", orderId },
    },
    runAt: new Date(),
    dedupeKey: `order:${orderId}:${label.toLowerCase()}`,
  });
}

async function scheduleCartAbandonment(userId) {
  const delayMs = (env.CART_ABANDONMENT_DELAY_MINUTES || 30) * 60 * 1000;
  const runAt = new Date(Date.now() + delayMs);
  const dayBucket = new Date().toISOString().slice(0, 10);
  const dedupeKey = `cart-abandon:${String(userId)}:${dayBucket}`;

  await NotificationJob.findOneAndUpdate(
    { dedupeKey },
    {
      $set: {
        userId,
        type: "cart_abandonment",
        payload: {
          title: "Items waiting in your bag",
          body: "Complete checkout before your selected styles sell out.",
          data: { url: "/(tabs)/bag" },
        },
        runAt,
        nextAttemptAt: runAt,
        status: "pending",
      },
      $setOnInsert: { attempts: 0, lockedUntil: null, dedupeKey },
    },
    { upsert: true, new: true }
  );
}

async function cancelCartAbandonment(userId) {
  await NotificationJob.updateMany(
    {
      userId,
      type: "cart_abandonment",
      status: { $in: ["pending", "failed"] },
    },
    { $set: { status: "cancelled", lockedUntil: null } }
  );
}

setCartAbandonmentHook({
  scheduleForUser: scheduleCartAbandonment,
  cancelForUser: cancelCartAbandonment,
});

setOrderHooks({
  onOrderCreatedNotification: async (userId, order) => {
    const job = await enqueueOrderUpdate(userId, order, order.status || "Processing");
    // Real-time dispatch attempted immediately (non-blocking)
    await processDueJobs({ limit: 10, jobIds: [job._id] }).catch(() => {});
  },
  onCartCheckedOut: cancelCartAbandonment,
});

async function claimDueJobs({ limit = BATCH_LIMIT, now = new Date(), jobIds = null } = {}) {
  const claimed = [];
  const leaseUntil = new Date(now.getTime() + LEASE_MS);

  for (let i = 0; i < limit; i++) {
    const query = {
      status: { $in: ["pending", "failed"] },
      nextAttemptAt: { $lte: now },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
    };
    if (Array.isArray(jobIds) && jobIds.length > 0) {
      query._id = { $in: jobIds };
    }

    const job = await NotificationJob.findOneAndUpdate(
      query,
      {
        $set: { status: "processing", lockedUntil: leaseUntil },
      },
      { sort: { nextAttemptAt: 1, _id: 1 }, new: true }
    );
    if (!job) break;
    claimed.push(job);
  }

  return claimed;
}

async function countMarketingSentToday(userId, now = new Date()) {
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  return NotificationJob.countDocuments({
    userId,
    type: "cart_abandonment",
    status: "sent",
    updatedAt: { $gte: dayStart },
  });
}

async function handleJobFailure(job, errorMessage, now = new Date()) {
  const nextAttempts = job.attempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    await NotificationJob.updateOne(
      { _id: job._id },
      {
        $set: {
          status: "dead",
          attempts: nextAttempts,
          lockedUntil: null,
          lastError: errorMessage,
        },
      }
    );
    return "dead";
  }

  const nextAttemptAt = new Date(now.getTime() + computeBackoffMs(nextAttempts));
  await NotificationJob.updateOne(
    { _id: job._id },
    {
      $set: {
        status: "failed",
        attempts: nextAttempts,
        nextAttemptAt,
        lockedUntil: null,
        lastError: errorMessage,
      },
    }
  );
  return "failed";
}

async function processReceiptCheckJob(job) {
  const ticketId = job.payload?.ticketId || job.ticketId;
  const tokenStr = job.payload?.token;
  if (!ticketId) {
    await NotificationJob.updateOne(
      { _id: job._id },
      { $set: { status: "sent", lockedUntil: null } }
    );
    return { checked: false };
  }

  const receipts = await pushProvider.checkExpoReceipts([ticketId]);
  const receipt = receipts[ticketId];
  if (receipt && receipt.status === "error" && receipt.details?.error === "DeviceNotRegistered") {
    if (tokenStr) {
      await DeviceToken.updateOne({ token: tokenStr }, { $set: { active: false } });
    }
  }

  await NotificationJob.updateOne(
    { _id: job._id },
    { $set: { status: "sent", lockedUntil: null } }
  );
  return { checked: true, status: receipt?.status || "ok" };
}

async function processDueJobs({ limit = BATCH_LIMIT, now = new Date(), jobIds = null } = {}) {
  const claimed = await claimDueJobs({ limit, now, jobIds });
  const summary = { claimed: claimed.length, sent: 0, failed: 0, dead: 0, deferred: 0 };
  if (claimed.length === 0) return summary;

  const expoQueue = [];

  for (const job of claimed) {
    try {
      if (job.type === "receipt_check") {
        await processReceiptCheckJob(job);
        summary.sent += 1;
        continue;
      }

      // Marketing rate limit and quiet hours apply ONLY to marketing (cart_abandonment); order_update is exempt
      if (job.type === "cart_abandonment") {
        if (isWithinQuietHours(now)) {
          const nextWindow = nextActiveWindowStart(now);
          await NotificationJob.updateOne(
            { _id: job._id },
            { $set: { status: "pending", nextAttemptAt: nextWindow, lockedUntil: null } }
          );
          summary.deferred += 1;
          continue;
        }

        const sentToday = await countMarketingSentToday(job.userId, now);
        if (sentToday >= env.PUSH_MARKETING_DAILY_LIMIT) {
          await NotificationJob.updateOne(
            { _id: job._id },
            {
              $set: {
                status: "cancelled",
                lockedUntil: null,
                lastError: "Daily marketing push cap reached",
              },
            }
          );
          summary.deferred += 1;
          continue;
        }
      }

      const tokens = await DeviceToken.find({ userId: job.userId, active: true }).lean();
      if (tokens.length === 0) {
        await NotificationJob.updateOne(
          { _id: job._id },
          { $set: { status: "sent", lockedUntil: null } }
        );
        summary.sent += 1;
        continue;
      }

      const nativeTokens = tokens.filter((t) => t.platform === "ios" || t.platform === "android");
      const webTokens = tokens.filter((t) => t.platform === "web" && t.subscription);

      // Send Web Push notifications
      for (const wt of webTokens) {
        try {
          await pushProvider.sendWebPush(wt.subscription, job.payload);
        } catch (webErr) {
          const code = webErr?.statusCode;
          if (code === 404 || code === 410) {
            await DeviceToken.updateOne({ _id: wt._id }, { $set: { active: false } });
          } else {
            throw webErr;
          }
        }
      }

      if (nativeTokens.length > 0) {
        for (const nt of nativeTokens) {
          expoQueue.push({
            job,
            token: nt.token,
            message: {
              to: nt.token,
              sound: "default",
              title: job.payload.title,
              body: job.payload.body,
              data: job.payload.data || {},
            },
          });
        }
      } else {
        await NotificationJob.updateOne(
          { _id: job._id },
          { $set: { status: "sent", lockedUntil: null } }
        );
        summary.sent += 1;
      }
    } catch (err) {
      const outcome = await handleJobFailure(job, err?.message || "Push delivery error", now);
      if (outcome === "dead") summary.dead += 1;
      else summary.failed += 1;
    }
  }

  // Send native Expo messages in batches of up to 100
  for (let offset = 0; offset < expoQueue.length; offset += BATCH_LIMIT) {
    const batch = expoQueue.slice(offset, offset + BATCH_LIMIT);
    try {
      const tickets = await pushProvider.sendExpoBatch(batch.map((b) => b.message));
      for (let i = 0; i < batch.length; i++) {
        const { job, token } = batch[i];
        const ticket = tickets[i] || { status: "ok" };

        if (ticket.status === "error") {
          if (ticket.details?.error === "DeviceNotRegistered") {
            await DeviceToken.updateOne({ token }, { $set: { active: false } });
            await NotificationJob.updateOne(
              { _id: job._id },
              { $set: { status: "sent", lockedUntil: null } }
            );
            summary.sent += 1;
          } else {
            const outcome = await handleJobFailure(
              job,
              ticket.message || "Expo push error",
              now
            );
            if (outcome === "dead") summary.dead += 1;
            else summary.failed += 1;
          }
          continue;
        }

        const ticketId = ticket.id || null;
        await NotificationJob.updateOne(
          { _id: job._id },
          { $set: { status: "sent", ticketId, lockedUntil: null } }
        );
        summary.sent += 1;

        if (ticketId) {
          await enqueueJob({
            userId: job.userId,
            type: "receipt_check",
            payload: { ticketId, token },
            runAt: new Date(now.getTime() + RECEIPT_DELAY_MS),
            dedupeKey: `receipt:${ticketId}`,
          });
        }
      }
    } catch (batchErr) {
      for (const { job } of batch) {
        const outcome = await handleJobFailure(
          job,
          batchErr?.message || "Expo batch error",
          now
        );
        if (outcome === "dead") summary.dead += 1;
        else summary.failed += 1;
      }
    }
  }

  return summary;
}

async function updateOrderStatusAndNotify(userId, orderId, status) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId },
    { $set: { status } },
    { new: true }
  ).lean();
  if (!order) {
    throw notFound("Order not found", "ORDER_NOT_FOUND");
  }
  const job = await enqueueOrderUpdate(userId, order, status);
  return { order, notificationJob: job };
}

module.exports = {
  MAX_ATTEMPTS,
  RECEIPT_DELAY_MS,
  registerDeviceToken,
  unbindDeviceToken,
  enqueueJob,
  enqueueOrderUpdate,
  scheduleCartAbandonment,
  cancelCartAbandonment,
  claimDueJobs,
  processDueJobs,
  updateOrderStatusAndNotify,
  isWithinQuietHours,
  computeBackoffMs,
  runInBackground,
};
