const express = require("express");
const { z } = require("zod");
const cartController = require("../controllers/cartController");
const { requireAuth, requireSelfParam } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const itemIdParam = z.object({
  itemid: z.string().regex(objectIdRegex, "Invalid cart item ID"),
});

const userIdParam = z.object({
  userid: z.string().regex(objectIdRegex, "Invalid user ID"),
});

const addSchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid productId"),
  size: z.string().trim().min(1, "Size is required").max(20),
  quantity: z.number().int().min(1).max(20).optional().default(1),
  userId: z.string().regex(objectIdRegex).optional(),
});

const quantitySchema = z.object({
  quantity: z.number().int().min(1).max(20),
  version: z.number().int().min(1),
});

const versionSchema = z.object({
  version: z.number().int().min(1),
});

const checkoutSchema = z.object({
  shippingAddress: z.string().trim().min(5, "Shipping address is required").max(500),
  paymentMethod: z.string().trim().min(1).max(40).optional().default("CARD"),
  confirmPriceChanges: z.boolean().optional().default(false),
  simulatePaymentFailure: z.boolean().optional().default(false),
});

router.get("/", requireAuth, cartController.getCart);
router.post("/", requireAuth, validate({ body: addSchema }), cartController.addItem);
router.post("/validate", requireAuth, cartController.validateCart);
router.post("/checkout", requireAuth, validate({ body: checkoutSchema }), cartController.checkout);
router.get("/:userid", requireAuth, validate({ params: userIdParam }), requireSelfParam("userid"), cartController.getCart);
router.patch("/:itemid/quantity", requireAuth, validate({ params: itemIdParam, body: quantitySchema }), cartController.changeQuantity);
router.patch("/:itemid/save", requireAuth, validate({ params: itemIdParam, body: versionSchema }), cartController.moveToSaved);
router.patch("/:itemid/move-to-cart", requireAuth, validate({ params: itemIdParam, body: versionSchema }), cartController.moveToCart);
router.delete("/:itemid", requireAuth, validate({ params: itemIdParam }), cartController.removeItem);

module.exports = router;
