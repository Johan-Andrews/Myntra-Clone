const mongoose = require("mongoose");

const AuditLogSchema = new mongoose.Schema({
  transactionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Transaction",
    required: true,
  },
  event: {
    type: String,
    required: true,
    enum: ["created", "payment_succeeded", "payment_failed", "refunded", "webhook_ignored"],
  },
  fromStatus: { type: String, default: null },
  toStatus: { type: String, required: true },
  actor: { type: String, required: true, default: "system" },
  timestamp: { type: Date, required: true, default: Date.now },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
});

// Append-only audit log indexed by transaction chronological order
AuditLogSchema.index({ transactionId: 1, timestamp: 1, _id: 1 });

module.exports = mongoose.model("AuditLog", AuditLogSchema);
