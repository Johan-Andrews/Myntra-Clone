const mongoose = require("mongoose");
const { env } = require("../config/env");

function computeDefaultExpiry() {
  const days = env.BROWSING_HISTORY_TTL_DAYS || 90;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

const BrowsingHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    viewedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: computeDefaultExpiry,
    },
  },
  { timestamps: true }
);

BrowsingHistorySchema.index({ userId: 1, productId: 1 }, { unique: true });
BrowsingHistorySchema.index({ userId: 1, viewedAt: -1 });
BrowsingHistorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("BrowsingHistory", BrowsingHistorySchema);
