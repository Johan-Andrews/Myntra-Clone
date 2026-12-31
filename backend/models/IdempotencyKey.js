const mongoose = require("mongoose");

const IdempotencyKeySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    scope: { type: String, required: true, enum: ["cart_add", "checkout"] },
    key: { type: String, required: true, trim: true },
    requestHash: { type: String, required: true },
    status: { type: String, enum: ["processing", "completed"], default: "processing" },
    responseStatus: { type: Number },
    responseBody: { type: mongoose.Schema.Types.Mixed },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

IdempotencyKeySchema.index({ userId: 1, scope: 1, key: 1 }, { unique: true });
IdempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("IdempotencyKey", IdempotencyKeySchema);
