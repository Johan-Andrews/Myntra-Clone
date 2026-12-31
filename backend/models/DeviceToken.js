const mongoose = require("mongoose");

const DeviceTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    token: { type: String, required: true, unique: true, trim: true },
    platform: {
      type: String,
      required: true,
      enum: ["ios", "android", "web"],
    },
    subscription: { type: mongoose.Schema.Types.Mixed, default: null },
    lastSeenAt: { type: Date, required: true, default: Date.now },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true }
);

DeviceTokenSchema.index({ userId: 1, active: 1 });

module.exports = mongoose.model("DeviceToken", DeviceTokenSchema);
