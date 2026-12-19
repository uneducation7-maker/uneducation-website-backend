
const escapeHtml = (value) =>
  String(value ?? "-").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));

const buildHtml = (data) => `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;">
    
    <div style="background:#0b2545;padding:24px;border-radius:10px 10px 0 0;">
      <h2 style="color:#ffffff;margin:0;">
        New Application Inquiry — U.N. Education
      </h2>
    </div>

    <div style="border:1px solid #e2e8f0;padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;color:#1a2b4c;">

        <tr>
          <td style="padding:8px;font-weight:bold;">Full Name</td>
          <td>${escapeHtml(data.fullName)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Email</td>
          <td>${escapeHtml(data.email)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Phone</td>
          <td>${escapeHtml(data.phone)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">IELTS Score</td>
          <td>${escapeHtml(data.ieltsScore)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">GPA</td>
          <td>${escapeHtml(data.gpa)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Passed Year</td>
          <td>${escapeHtml(data.passedYear)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Country</td>
          <td>${escapeHtml(data.country)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Interested University</td>
          <td>${escapeHtml(data.interestedUniversity)}</td>
        </tr>

        <tr>
          <td style="padding:8px;font-weight:bold;">Message</td>
          <td>${escapeHtml(data.message)}</td>
        </tr>

      </table>

      <hr style="border:0;border-top:1px solid #ddd;margin:20px 0;">

      <p style="color:#0b2545;font-weight:bold;">
        U.N. EDUCATION PVT. LTD.
      </p>

      <p>Unlocking Next Opportunity</p>
      <p>Putalisadak, New Plaza, Kathmandu</p>
      <p>www.uneducation.edu.np</p>

    </div>
  </div>
`;

const sendContactEmail = async (data) => {
  const apiKey = process.env.RESEND_API_KEY;
  const mailFrom = process.env.MAIL_FROM;
  const mailTo = process.env.MAIL_TO;

  if (!apiKey || !mailFrom || !mailTo) {
    throw new Error("Resend email configuration is missing");
  }

  console.log("[mail] Sending email via Resend...");

  try {
    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(15000),

        body: JSON.stringify({
          from: mailFrom,
          to: [mailTo],
          reply_to: data.email,
          subject: `New Inquiry: ${data.fullName} - U.N. Education`,
          html: buildHtml(data),
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || `Resend HTTP ${response.status}`
      );
    }

    console.log("[mail] Email accepted by Resend:", result.id);

    return result;

  } catch (error) {
    console.error("[mail] Email failed:", error.message);
    throw error;
  }
};

module.exports = { sendContactEmail };
