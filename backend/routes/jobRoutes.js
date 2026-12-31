const express = require("express");
const notificationController = require("../controllers/notificationController");

const router = express.Router();

router.post("/process", notificationController.processJobs);
router.get("/process", notificationController.processJobs);

module.exports = router;
