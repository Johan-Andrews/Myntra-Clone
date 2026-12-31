const catalogService = require("../services/catalogService");

async function getCategories(req, res, next) {
  try {
    const categories = await catalogService.listCategories();
    return res.status(200).json(categories);
  } catch (err) {
    return next(err);
  }
}

async function getProducts(req, res, next) {
  try {
    const products = await catalogService.listProducts(req.query);
    return res.status(200).json(products);
  } catch (err) {
    return next(err);
  }
}

async function getProductById(req, res, next) {
  try {
    const product = await catalogService.getProductById(req.params.id);
    return res.status(200).json(product);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getCategories, getProducts, getProductById };
