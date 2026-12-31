const orderService = require("../services/orderService");
const notificationService = require("../services/notificationService");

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

async function updateOrderStatus(req, res, next) {
  try {
    const { order, notificationJob } = await notificationService.updateOrderStatusAndNotify(
      req.user._id,
      req.params.id,
      req.body.status
    );
    notificationService.runInBackground(
      req,
      notificationService.processDueJobs({ limit: 10, jobIds: [notificationJob._id] })
    );
    return res.status(200).json({ order });
  } catch (err) {
    return next(err);
  }
}

module.exports = { createOrder, getUserOrders, updateOrderStatus };
