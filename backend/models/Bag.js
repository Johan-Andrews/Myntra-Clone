const mongoose = require("mongoose");

const BagItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    size: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    state: {
      type: String,
      enum: ["active", "saved"],
      default: "active",
      required: true,
    },
    priceAtAddPaise: { type: Number, required: true, min: 0 },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  { timestamps: true }
);

// Unique index prevents an item+size from existing simultaneously in both active and saved states.
BagItemSchema.index({ userId: 1, productId: 1, size: 1 }, { unique: true });
BagItemSchema.index({ userId: 1, state: 1 });

module.exports = mongoose.model("Bag", BagItemSchema);
