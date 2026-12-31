const mongoose = require("mongoose");

const NotificationJobSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      required: true,
      enum: ["order_update", "cart_abandonment", "receipt_check"],
    },
    payload: { type: mongoose.Schema.Types.Mixed, required: true, default: {} },
    runAt: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      required: true,
      enum: ["pending", "processing", "sent", "failed", "dead", "cancelled"],
      default: "pending",
    },
    attempts: { type: Number, required: true, default: 0 },
    nextAttemptAt: { type: Date, required: true, default: Date.now },
    lockedUntil: { type: Date, default: null },
    dedupeKey: { type: String, required: true, unique: true, trim: true },
    ticketId: { type: String, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

NotificationJobSchema.index({ status: 1, nextAttemptAt: 1, lockedUntil: 1 });
NotificationJobSchema.index({ userId: 1, type: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("NotificationJob", NotificationJobSchema);
