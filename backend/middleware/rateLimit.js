const RateLimitEntry = require("../models/RateLimitEntry");
const { tooManyRequests } = require("../utils/errors");

/**
 * MongoDB-backed fixed-window rate limiter so limits persist across Vercel serverless instances.
 */
function createRateLimiter({ windowMs = 60 * 1000, max = 120, prefix = "api" } = {}) {
  return async (req, res, next) => {
    try {
      // Skip rate limiting in unit/integration test mode unless explicitly requested
      if (process.env.NODE_ENV === "test" && !req.headers["x-enable-rate-limit"]) {
        return next();
      }
      const actor = req.user?._id || req.ip || "unknown";
      const bucket = Math.floor(Date.now() / windowMs);
      const key = `${prefix}:${actor}:${bucket}`;
      const expiresAt = new Date((bucket + 1) * windowMs + 1000);

      const entry = await RateLimitEntry.findOneAndUpdate(
        { key },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt },
        },
        { upsert: true, new: true }
      );

      res.setHeader("X-RateLimit-Limit", String(max));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));

      if (entry.count > max) {
        return next(tooManyRequests("Rate limit exceeded. Please try again shortly."));
      }
      return next();
    } catch (err) {
      // Fail open if rate-limit store has a transient issue
      return next();
    }
  };
}

module.exports = { createRateLimiter };
