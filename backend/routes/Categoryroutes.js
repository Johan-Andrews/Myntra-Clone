const express = require("express");
const catalogController = require("../controllers/catalogController");
const { optionalAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/", optionalAuth, catalogController.getCategories);

module.exports = router;
