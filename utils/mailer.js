import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    return null;
  }
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
  return transporter;
};

export const sendTransactionalEmail = async ({ to, subject, html, text }) => {
  try {
    const client = getTransporter();
    if (!client) {
      console.log(`[Mailer] SMTP not configured. Preview email -> To: ${to} | Subject: ${subject}`);
      return { sent: false, mode: 'unconfigured' };
    }
    const info = await client.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text: text || subject,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn('[Mailer] Email delivery error (non-fatal):', err.message);
    return { sent: false, error: err.message };
  }
};

export const sendBookingEmail = async ({ to, name, trackingNumber, serviceTitle, status, amount }) => {
  const subject = `Sahulat Booking ${trackingNumber} — ${status}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
      <h2 style="color: #0b044b;">Sahulat Service Update</h2>
      <p>Hello ${name},</p>
      <p>Your booking <strong>${trackingNumber}</strong> for <strong>${serviceTitle}</strong> is now <strong>${status}</strong>.</p>
      ${amount ? `<p>Total Amount: <strong>PKR ${Number(amount).toLocaleString()}</strong></p>` : ''}
      <p style="color: #64748b; font-size: 13px;">Sahulat — One App for Everyday Services</p>
    </div>
  `;
  return sendTransactionalEmail({ to, subject, html });
};

export const sendVerificationEmail = async ({ to, name, businessName, verificationStatus, notes }) => {
  const subject = `Sahulat Provider Verification: ${verificationStatus.toUpperCase()}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
      <h2 style="color: #0b044b;">Provider Application Update</h2>
      <p>Hello ${name},</p>
      <p>Your provider profile <strong>${businessName}</strong> has been marked as <strong>${verificationStatus}</strong>.</p>
      ${notes ? `<p>Reviewer notes: ${notes}</p>` : ''}
      <p style="color: #64748b; font-size: 13px;">Sahulat Marketplace Administration</p>
    </div>
  `;
  return sendTransactionalEmail({ to, subject, html });
};
