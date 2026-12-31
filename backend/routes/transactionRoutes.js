const express = require("express");
const { z } = require("zod");
const transactionController = require("../controllers/transactionController");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const filterQuerySchema = z.object({
  status: z.enum(["pending", "success", "failed", "refunded"]).optional(),
  mode: z.enum(["CARD", "UPI", "COD", "NETBANKING", "WALLET"]).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  minAmountPaise: z.coerce.number().int().min(0).optional(),
  maxAmountPaise: z.coerce.number().int().min(0).optional(),
  sortBy: z.enum(["createdAt", "date", "amount", "amountPaise"]).optional().default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const webhookSchema = z.object({
  eventId: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(80),
  gatewayPaymentId: z.string().trim().min(1).max(120),
  status: z.enum(["pending", "success", "failed", "refunded"]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const idParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid transaction ID"),
});

router.get("/", requireAuth, validate({ query: filterQuerySchema }), transactionController.list);
router.get("/export.csv", requireAuth, validate({ query: filterQuerySchema }), transactionController.exportCsv);
router.get("/:id/audit", requireAuth, validate({ params: idParamSchema }), transactionController.audit);
router.post("/:id/receipt-token", requireAuth, validate({ params: idParamSchema }), transactionController.createReceiptLink);
router.get("/:id/receipt.pdf", optionalAuth, validate({ params: idParamSchema }), transactionController.receiptPdf);
router.post("/webhook", validate({ body: webhookSchema }), transactionController.webhook);

module.exports = router;
