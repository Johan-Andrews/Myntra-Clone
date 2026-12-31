const mongoose = require("mongoose");

const TransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    gatewayPaymentId: { type: String, required: true, unique: true, trim: true },
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    mode: {
      type: String,
      required: true,
      enum: ["CARD", "UPI", "COD", "NETBANKING", "WALLET"],
      default: "CARD",
    },
    amountPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      required: true,
      enum: ["pending", "success", "failed", "refunded"],
      default: "pending",
    },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

TransactionSchema.index({ userId: 1, createdAt: -1, _id: -1 });
TransactionSchema.index({ userId: 1, status: 1, createdAt: -1, _id: -1 });
TransactionSchema.index({ userId: 1, mode: 1, createdAt: -1, _id: -1 });
TransactionSchema.index({ userId: 1, amountPaise: -1, _id: -1 });

module.exports = mongoose.model("Transaction", TransactionSchema);
