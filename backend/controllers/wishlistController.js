const wishlistService = require("../services/wishlistService");

async function add(req, res, next) {
  try {
    const item = await wishlistService.addToWishlist(req.user._id, req.body.productId);
    return res.status(200).json(item);
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const items = await wishlistService.listWishlist(req.user._id);
    return res.status(200).json(items);
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    await wishlistService.removeFromWishlist(req.user._id, req.params.itemid);
    return res.status(200).json({ message: "Item removed from Wishlist" });
  } catch (err) {
    return next(err);
  }
}

module.exports = { add, list, remove };
