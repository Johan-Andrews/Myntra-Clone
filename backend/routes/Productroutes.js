const express = require("express");
const { z } = require("zod");
const catalogController = require("../controllers/catalogController");
const { optionalAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const listQuerySchema = z.object({
  category: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
});

const idParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid product ID"),
});

router.get("/", optionalAuth, validate({ query: listQuerySchema }), catalogController.getProducts);
router.get("/:id", optionalAuth, validate({ params: idParamSchema }), catalogController.getProductById);

module.exports = router;
