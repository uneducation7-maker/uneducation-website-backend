const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== "false",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const buildHtml = (data) => `
  <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto;">
    <div style="background: linear-gradient(135deg, #0b2545, #1f5fb0); padding: 24px; border-radius: 10px 10px 0 0;">
      <h2 style="color: #ffffff; margin: 0;">New Application Inquiry — U.N. Education</h2>
    </div>
    <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px;">
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #1a2b4c;">
        <tr><td style="padding: 8px 0; font-weight: bold; width: 40%;">Full Name</td><td>${data.fullName}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">Email</td><td>${data.email}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">Phone</td><td>${data.phone || "-"}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">IELTS Score</td><td>${data.ieltsScore}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">GPA</td><td>${data.gpa}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">Passed Year</td><td>${data.passedYear}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">Country</td><td>${data.country}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold;">Interested University</td><td>${data.interestedUniversity}</td></tr>
        <tr><td style="padding: 8px 0; font-weight: bold; vertical-align: top;">Message</td><td>${data.message || "-"}</td></tr>
      </table>
    </div>
  </div>
`;

const sendContactEmail = async (data) => {
  const mailTo = process.env.MAIL_TO || "uneducation7@gmail.com";
  await transporter.sendMail({
    from: `"U.N. Education Website" <${process.env.SMTP_USER}>`,
    to: mailTo,
    replyTo: data.email,
    subject: `New Inquiry: ${data.fullName} — Interested in ${data.interestedUniversity}`,
    html: buildHtml(data),
  });
};

module.exports = { sendContactEmail };
