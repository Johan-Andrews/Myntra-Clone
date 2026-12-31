const express = require("express");
const { z } = require("zod");
const recommendationController = require("../controllers/recommendationController");
const { optionalAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const querySchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid productId").optional(),
  limit: z.coerce.number().int().min(1).max(30).optional().default(12),
});

router.get("/", optionalAuth, validate({ query: querySchema }), recommendationController.list);

module.exports = router;
