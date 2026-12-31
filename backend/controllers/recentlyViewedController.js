const recentlyViewedService = require("../services/recentlyViewedService");

async function list(req, res, next) {
  try {
    const items = await recentlyViewedService.getRecentlyViewed(req.user._id);
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
}

async function record(req, res, next) {
  try {
    const items = await recentlyViewedService.recordProductView(req.user._id, req.body);
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
}

async function merge(req, res, next) {
  try {
    const items = await recentlyViewedService.mergeRecentlyViewed(
      req.user._id,
      req.body.items
    );
    return res.status(200).json({ items, merged: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, record, merge };
