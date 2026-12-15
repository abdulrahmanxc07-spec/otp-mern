const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  otpHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, default: Date.now },
  // MongoDB deletes the document automatically once this time passes
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

module.exports = mongoose.model("Otp", otpSchema);
