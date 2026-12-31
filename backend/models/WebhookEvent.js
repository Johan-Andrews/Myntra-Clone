const mongoose = require("mongoose");

const WebhookEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true, trim: true },
  type: { type: String, required: true, trim: true },
  processedAt: { type: Date, required: true, default: Date.now },
});

module.exports = mongoose.model("WebhookEvent", WebhookEventSchema);
