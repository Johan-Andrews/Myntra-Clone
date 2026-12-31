const recommendationService = require("../services/recommendationService");

async function list(req, res, next) {
  try {
    const result = await recommendationService.getRecommendations({
      userId: req.user ? req.user._id : null,
      productId: req.query.productId || null,
      limit: req.query.limit,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = { list };
