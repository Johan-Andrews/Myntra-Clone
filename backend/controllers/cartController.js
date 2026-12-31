const cartService = require("../services/cartService");
const orderService = require("../services/orderService");

async function getCart(req, res, next) {
  try {
    const cart = await cartService.getCart(req.user._id);
    return res.status(200).json(cart);
  } catch (err) {
    return next(err);
  }
}

async function addItem(req, res, next) {
  try {
    const key = req.headers["idempotency-key"];
    const result = await cartService.addToCart(req.user._id, req.body, key);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
}

async function changeQuantity(req, res, next) {
  try {
    const item = await cartService.updateQuantity(req.user._id, req.params.itemid, req.body);
    return res.status(200).json(item);
  } catch (err) {
    return next(err);
  }
}

async function moveToSaved(req, res, next) {
  try {
    const item = await cartService.setItemState(
      req.user._id,
      req.params.itemid,
      "saved",
      req.body.version
    );
    return res.status(200).json(item);
  } catch (err) {
    return next(err);
  }
}

async function moveToCart(req, res, next) {
  try {
    const item = await cartService.setItemState(
      req.user._id,
      req.params.itemid,
      "active",
      req.body.version
    );
    return res.status(200).json(item);
  } catch (err) {
    return next(err);
  }
}

async function removeItem(req, res, next) {
  try {
    const version =
      req.body?.version !== undefined
        ? Number(req.body.version)
        : req.query?.version !== undefined
        ? Number(req.query.version)
        : undefined;
    await cartService.removeCartItem(req.user._id, req.params.itemid, version);
    return res.status(200).json({ message: "Item removed from bag" });
  } catch (err) {
    return next(err);
  }
}

async function validateCart(req, res, next) {
  try {
    const result = await cartService.validateCartForCheckout(req.user._id);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function checkout(req, res, next) {
  try {
    const key = req.headers["idempotency-key"];
    const result = await orderService.checkout(req.user._id, req.body, key);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCart,
  addItem,
  changeQuantity,
  moveToSaved,
  moveToCart,
  removeItem,
  validateCart,
  checkout,
};
