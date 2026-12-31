const express = require("express");
const { z } = require("zod");
const wishlistController = require("../controllers/wishlistController");
const { requireAuth, requireSelfParam } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const addSchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid productId"),
  userId: z.string().regex(objectIdRegex).optional(),
});

router.post("/", requireAuth, validate({ body: addSchema }), wishlistController.add);
router.get("/", requireAuth, wishlistController.list);
router.get(
  "/:userid",
  requireAuth,
  validate({ params: z.object({ userid: z.string().regex(objectIdRegex) }) }),
  requireSelfParam("userid"),
  wishlistController.list
);
router.delete(
  "/:itemid",
  requireAuth,
  validate({ params: z.object({ itemid: z.string().regex(objectIdRegex) }) }),
  wishlistController.remove
);

module.exports = router;
