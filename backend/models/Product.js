const mongoose = require("mongoose");

const ProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    discount: { type: String, default: "" },
    description: { type: String, default: "" },
    sizes: [{ type: String }],
    images: [{ type: String }],
    category: { type: String, default: "General", trim: true },
    subcategory: { type: String, default: "", trim: true },
    stock: { type: Number, default: 50, min: 0 },
    isActive: { type: Boolean, default: true },
    popularityScore: { type: Number, default: 0 },
    viewsCount: { type: Number, default: 0 },
    wishlistCount: { type: Number, default: 0 },
    purchaseCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Task D: compound index for category, active status, and precomputed popularity
ProductSchema.index({ category: 1, isActive: 1, popularityScore: -1 });
ProductSchema.index({ isActive: 1, popularityScore: -1 });

module.exports = mongoose.model("Product", ProductSchema);
