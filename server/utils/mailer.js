const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
});

module.exports = async function sendOtpMail(to, otp) {
  await transporter.sendMail({
    from: `"Your App" <${process.env.MAIL_USER}>`,
    to,
    subject: "Your verification code",
    text: `Your verification code is ${otp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px">
        <h2 style="margin:0 0 8px">Verify your email</h2>
        <p style="color:#555">Enter this code to continue:</p>
        <p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:16px 0">${otp}</p>
        <p style="color:#888;font-size:13px">This code expires in 5 minutes. If you didn't ask for it, ignore this email.</p>
      </div>`,
  });
};
