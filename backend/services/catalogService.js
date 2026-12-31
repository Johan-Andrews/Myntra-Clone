const Category = require("../models/Category");
const Product = require("../models/Product");
const { notFound } = require("../utils/errors");

async function listCategories() {
  return Category.find().populate({
    path: "productId",
    match: { isActive: { $ne: false } },
  });
}

async function listProducts({ category, search, includeInactive = false } = {}) {
  const filter = {};
  if (!includeInactive) {
    filter.isActive = { $ne: false };
  }
  if (category) {
    filter.category = category;
  }
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { brand: regex }, { category: regex }];
  }
  return Product.find(filter).sort({ popularityScore: -1, createdAt: -1 });
}

async function getProductById(productId) {
  const product = await Product.findById(productId);
  if (!product) {
    throw notFound("Product not found", "PRODUCT_NOT_FOUND");
  }
  return product;
}

module.exports = { listCategories, listProducts, getProductById };
