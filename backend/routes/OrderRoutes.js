const express = require("express");
const { z } = require("zod");
const orderController = require("../controllers/orderController");
const { requireAuth, requireSelfParam } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const createOrderSchema = z.object({
  shippingAddress: z.string().trim().min(5).max(500),
  paymentMethod: z.string().trim().min(1).max(40).optional().default("CARD"),
  confirmPriceChanges: z.boolean().optional().default(false),
  simulatePaymentFailure: z.boolean().optional().default(false),
});

const statusUpdateSchema = z.object({
  status: z.enum(["Pending", "Processing", "Shipped", "Delivered", "Cancelled"]),
});

router.post("/create", requireAuth, validate({ body: createOrderSchema }), orderController.createOrder);
router.post(
  "/create/:userId",
  requireAuth,
  validate({ params: z.object({ userId: z.string().regex(objectIdRegex) }), body: createOrderSchema }),
  requireSelfParam("userId"),
  orderController.createOrder
);
router.get("/user", requireAuth, orderController.getUserOrders);
router.get(
  "/user/:userid",
  requireAuth,
  validate({ params: z.object({ userid: z.string().regex(objectIdRegex) }) }),
  requireSelfParam("userid"),
  orderController.getUserOrders
);
router.patch(
  "/:id/status",
  requireAuth,
  validate({
    params: z.object({ id: z.string().regex(objectIdRegex) }),
    body: statusUpdateSchema,
  }),
  orderController.updateOrderStatus
);

module.exports = router;
