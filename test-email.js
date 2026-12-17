// test-email.js
// Run this directly to test your Gmail App Password without the rest of the app.
// Usage:
//   1. cd backend
//   2. node test-email.js

require("dotenv").config();
const nodemailer = require("nodemailer");

console.log("Testing with:");
console.log("  SMTP_HOST:", process.env.SMTP_HOST);
console.log("  SMTP_PORT:", process.env.SMTP_PORT);
console.log("  SMTP_SECURE:", process.env.SMTP_SECURE);
console.log("  SMTP_USER:", process.env.SMTP_USER);
console.log("  SMTP_PASS length:", process.env.SMTP_PASS ? process.env.SMTP_PASS.length : "MISSING");
console.log("  MAIL_TO:", process.env.MAIL_TO);
console.log("---");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== "false",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

transporter.verify((err, success) => {
  if (err) {
    console.error("❌ SMTP connection/auth FAILED:");
    console.error(err);
    process.exit(1);
  } else {
    console.log("✅ SMTP connection verified. Sending a test email now...");

    transporter.sendMail(
      {
        from: `"U.N. Education Test" <${process.env.SMTP_USER}>`,
        to: process.env.MAIL_TO || process.env.SMTP_USER,
        subject: "Test email from U.N. Education backend",
        text: "If you received this, your SMTP setup is working correctly.",
      },
      (err2, info) => {
        if (err2) {
          console.error("❌ Send FAILED:");
          console.error(err2);
          process.exit(1);
        } else {
          console.log("✅ Email sent successfully!");
          console.log(info);
        }
      }
    );
  }
});