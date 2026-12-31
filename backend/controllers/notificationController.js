const crypto = require("crypto");
const { env } = require("../config/env");
const notificationService = require("../services/notificationService");
const { unauthorized } = require("../utils/errors");

async function registerToken(req, res, next) {
  try {
    const doc = await notificationService.registerDeviceToken(req.user._id, req.body);
    return res.status(200).json({ device: doc });
  } catch (err) {
    return next(err);
  }
}

async function unbindToken(req, res, next) {
  try {
    const result = await notificationService.unbindDeviceToken(req.user._id, req.body.token);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

function getVapidPublicKey(req, res) {
  return res.status(200).json({ publicKey: env.VAPID_PUBLIC_KEY || null });
}

function verifyJobsSecret(req) {
  const headerSecret =
    req.headers["x-jobs-secret"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const expected = process.env.JOBS_CRON_SECRET || env.JOBS_CRON_SECRET;
  if (!expected || !headerSecret) return false;
  const a = Buffer.from(String(headerSecret), "utf8");
  const b = Buffer.from(String(expected), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function processJobs(req, res, next) {
  try {
    if (!verifyJobsSecret(req)) {
      return next(unauthorized("Invalid jobs scheduler secret", "INVALID_JOBS_SECRET"));
    }
    const summary = await notificationService.processDueJobs({ limit: 100 });
    return res.status(200).json({ ok: true, ...summary });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  registerToken,
  unbindToken,
  getVapidPublicKey,
  processJobs,
};
