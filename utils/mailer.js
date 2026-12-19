import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export const sendEmail = async (subject, message) => {
  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: process.env.MAIL_TO,
    subject,
    text: message,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
};