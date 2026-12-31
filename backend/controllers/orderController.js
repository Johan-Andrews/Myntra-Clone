const orderService = require("../services/orderService");

async function createOrder(req, res, next) {
  try {
    const key = req.headers["idempotency-key"];
    const result = await orderService.checkout(req.user._id, req.body, key);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
}

async function getUserOrders(req, res, next) {
  try {
    const orders = await orderService.listOrdersForUser(req.user._id);
    return res.status(200).json(orders);
  } catch (err) {
    return next(err);
  }
}

module.exports = { createOrder, getUserOrders };
