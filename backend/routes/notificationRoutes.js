const express = require("express");
const { z } = require("zod");
const notificationController = require("../controllers/notificationController");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();

const registerSchema = z.object({
  token: z.string().trim().min(5).max(500),
  platform: z.enum(["ios", "android", "web"]),
  subscription: z.record(z.string(), z.unknown()).nullable().optional(),
});

const unbindSchema = z.object({
  token: z.string().trim().min(5).max(500),
});

router.get("/vapid-public-key", notificationController.getVapidPublicKey);
router.post("/tokens", requireAuth, validate({ body: registerSchema }), notificationController.registerToken);
router.post("/tokens/unbind", requireAuth, validate({ body: unbindSchema }), notificationController.unbindToken);

module.exports = router;
