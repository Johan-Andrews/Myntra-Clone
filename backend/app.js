const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { env } = require("./config/env");
const { connectDB } = require("./config/db");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
const { createRateLimiter } = require("./middleware/rateLimit");

const userRouter = require("./routes/Userroutes");
const categoryRouter = require("./routes/Categoryroutes");
const productRouter = require("./routes/Productroutes");
const bagRouter = require("./routes/Bagroutes");
const wishlistRouter = require("./routes/Wishlistroutes");
const orderRouter = require("./routes/OrderRoutes");
const recentlyViewedRouter = require("./routes/recentlyViewedRoutes");
const recommendationRouter = require("./routes/recommendationRoutes");
const transactionRouter = require("./routes/transactionRoutes");
const notificationRouter = require("./routes/notificationRoutes");
const jobRouter = require("./routes/jobRoutes");

function isOriginAllowed(origin) {
  if (!origin) return true; // Mobile native apps, curl, Postman, same-origin server requests
  if (env.CORS_ORIGINS.includes("*")) return true;
  if (env.CORS_ORIGINS.includes(origin)) return true;
  // Allow localhost / 127.0.0.1 in non-production for Expo Web & local dev
  if (
    env.NODE_ENV !== "production" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return true;
  }
  return false;
}

function buildApiRouter() {
  const api = express.Router();

  api.get("/", (req, res) => {
    res.status(200).json({ status: "ok", message: "Myntra backend is running" });
  });

  api.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
  });

  api.use("/user", userRouter);
  api.use("/category", categoryRouter);
  api.use("/product", productRouter);
  api.use("/bag", bagRouter);
  api.use("/wishlist", wishlistRouter);
  api.use("/order", orderRouter);
  api.use("/Order", orderRouter);
  api.use("/recently-viewed", recentlyViewedRouter);
  api.use("/recommendations", recommendationRouter);
  api.use("/transactions", transactionRouter);
  api.use("/notifications", notificationRouter);
  api.use("/jobs", jobRouter);

  return api;
}

function createApp({ autoConnectDb = false, registerRoutes } = {}) {
  const app = express();

  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "Idempotency-Key",
        "X-Payment-Signature",
        "X-Jobs-Secret",
        "X-Enable-Rate-Limit",
      ],
    })
  );

  // Preserve rawBody for HMAC webhook signature verification (Task E)
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  if (autoConnectDb) {
    app.use(async (req, res, next) => {
      try {
        await connectDB();
        next();
      } catch (err) {
        next(err);
      }
    });
  }

  app.use(createRateLimiter({ windowMs: 60 * 1000, max: 200, prefix: "global" }));

  const apiRouter = buildApiRouter();
  if (typeof registerRoutes === "function") {
    registerRoutes(apiRouter);
  }

  app.use("/api", apiRouter);
  app.use("/", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
