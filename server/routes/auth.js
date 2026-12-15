const router = require("express").Router();
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const Otp = require("../models/Otp");
const sendOtpMail = require("../utils/mailer");

const RESEND_SECONDS = 120; // 2 minutes - keep in sync with the client countdown
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// POST /api/auth/send-otp   (also used for "Resend OTP")
router.post("/send-otp", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });

    // Server-side cooldown so the countdown can't be bypassed
    const existing = await Otp.findOne({ email });
    if (existing) {
      const wait = RESEND_SECONDS - Math.floor((Date.now() - existing.lastSentAt.getTime()) / 1000);
      if (wait > 0) {
        return res.status(429).json({ message: `Please wait ${wait}s before requesting a new code.`, retryAfter: wait });
      }
    }

    const otp = crypto.randomInt(100000, 1000000).toString(); // 6 digits
    const otpHash = await bcrypt.hash(otp, 10);

    await Otp.findOneAndUpdate(
      { email },
      { otpHash, attempts: 0, lastSentAt: new Date(), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
      { upsert: true, new: true }
    );

    try {
      await sendOtpMail(email, otp);
    } catch (mailErr) {
      // Mail failed: remove the record so the user is NOT locked out by the cooldown
      await Otp.deleteOne({ email });
      console.error("MAIL ERROR:", mailErr.message);
      const hint = mailErr.code === "EAUTH"
        ? "Email login failed. Check MAIL_USER and MAIL_PASS (Gmail App Password) in server/.env."
        : "Could not send the email. Check the server console for details.";
      return res.status(500).json({ message: hint });
    }

    res.json({ message: "Code sent. Check your email.", retryAfter: RESEND_SECONDS });
  } catch (err) {
    console.error("SEND-OTP ERROR:", err.message);
    res.status(500).json({ message: "Server error: " + err.message });
  }
});

// POST /api/auth/verify-otp
router.post("/verify-otp", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();
    if (!isEmail(email) || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: "Enter the 6-digit code." });
    }

    const record = await Otp.findOne({ email });
    if (!record || record.expiresAt < new Date()) {
      return res.status(400).json({ message: "Code expired. Request a new one." });
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      await record.deleteOne();
      return res.status(429).json({ message: "Too many wrong attempts. Request a new code." });
    }

    const ok = await bcrypt.compare(otp, record.otpHash);
    if (!ok) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({ message: `Wrong code. ${MAX_ATTEMPTS - record.attempts} attempts left.` });
    }

    await record.deleteOne(); // one-time use
    // TODO: create/find your User here and return a JWT or session
    res.json({ message: "Email verified.", verified: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Verification failed. Try again." });
  }
});

module.exports = router;
