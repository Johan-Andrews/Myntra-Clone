const express = require("express");
const { z } = require("zod");
const recentlyViewedController = require("../controllers/recentlyViewedController");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const viewItemSchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid productId"),
  viewedAt: z.union([z.string().datetime(), z.number(), z.date()]).optional(),
});

const mergeSchema = z.object({
  items: z.array(viewItemSchema).max(100),
});

router.get("/", requireAuth, recentlyViewedController.list);
router.post("/", requireAuth, validate({ body: viewItemSchema }), recentlyViewedController.record);
router.post("/merge", requireAuth, validate({ body: mergeSchema }), recentlyViewedController.merge);

module.exports = router;
