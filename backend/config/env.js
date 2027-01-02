const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const parseIntWithDefault = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: parseIntWithDefault(process.env.PORT, 5000),
  MONGO_URI: process.env.MONGO_URI || "",
  JWT_SECRET:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "dev-only-jwt-secret-change-in-production"),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  CORS_ORIGINS: (
    process.env.CORS_ORIGINS ||
    "http://localhost:8081,http://localhost:19006,http://localhost:3000"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  PAYMENT_WEBHOOK_SECRET:
    process.env.PAYMENT_WEBHOOK_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "dev-only-webhook-secret-change-in-production"),
  BROWSING_HISTORY_TTL_DAYS: parseIntWithDefault(
    process.env.BROWSING_HISTORY_TTL_DAYS,
    90
  ),
  PUSH_MARKETING_DAILY_LIMIT: parseIntWithDefault(
    process.env.PUSH_MARKETING_DAILY_LIMIT,
    3
  ),
  PUSH_QUIET_HOURS_START: parseIntWithDefault(
    process.env.PUSH_QUIET_HOURS_START,
    22
  ),
  PUSH_QUIET_HOURS_END: parseIntWithDefault(process.env.PUSH_QUIET_HOURS_END, 8),
  CART_ABANDONMENT_DELAY_MINUTES: parseIntWithDefault(
    process.env.CART_ABANDONMENT_DELAY_MINUTES,
    30
  ),
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || "",
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || "",
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || "mailto:admin@example.com",
  EXPO_ACCESS_TOKEN: process.env.EXPO_ACCESS_TOKEN || "",
  JOBS_CRON_SECRET:
    process.env.JOBS_CRON_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "dev-only-cron-secret-change-in-production"),
};

module.exports = { env };
