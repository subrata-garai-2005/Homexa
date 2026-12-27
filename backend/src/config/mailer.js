import nodemailer from 'nodemailer';
import Mailgen from 'mailgen';

let transporter = null;
let transporterKey = '';

const sanitizeHeaderValue = (value = '') =>
  String(value).replace(/[\r\n]+/g, ' ').trim();

export const getDefaultFromAddress = () => {
  if (process.env.EMAIL_FROM) return sanitizeHeaderValue(process.env.EMAIL_FROM);
  if (process.env.RESEND_API_KEY) return 'Homexa <onboarding@resend.dev>';
  if (process.env.SMTP_USER && process.env.SMTP_USER.includes('@')) {
    return `Homexa <${sanitizeHeaderValue(process.env.SMTP_USER)}>`;
  }
  return 'Homexa <noreply@homexa.com>';
};

export const getTransporter = () => {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (!host || !user || !pass) {
    console.log('⚠️ SMTP not configured - emails will be logged to console');
    return null;
  }

  const nextKey = `${host}:${port}:${secure}:${user}`;
  if (transporter && transporterKey === nextKey) return transporter;

  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000
  });
  transporterKey = nextKey;

  return transporter;
};

export const getMailGenerator = () => {
  return new Mailgen({
    theme: 'default',
    product: {
      name: 'Homexa',
      link: process.env.FRONTEND_URL || 'http://localhost:5173',
      logo: 'https://img.icons8.com/fluency/96/home--v1.png',
      copyright: '© 2026 Homexa. All rights reserved.'
    }
  });
};

const sendViaResend = async ({ from, to, subject, html, text, replyTo }) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;

  try {
    const payload = {
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text
    };
    if (replyTo) {
      payload.reply_to = replyTo;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {})
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.message || data?.name || `Resend HTTP ${res.status}`;
      console.error('Resend send error:', errMsg);
      return { messageId: `fallback_${Date.now()}`, error: errMsg, failed: true, provider: 'resend' };
    }

    console.log(`📧 Email sent via Resend: ${data.id}`);
    return { messageId: data.id, provider: 'resend' };
  } catch (error) {
    console.error('Resend send error:', error.message);
    return { messageId: `fallback_${Date.now()}`, error: error.message, failed: true, provider: 'resend' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

export const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  const cleanSubject = sanitizeHeaderValue(subject);
  const cleanReplyTo = replyTo ? sanitizeHeaderValue(replyTo) : undefined;
  const from = getDefaultFromAddress();

  if (process.env.NODE_ENV === 'test' && process.env.ALLOW_TEST_EMAIL !== 'true') {
    return { messageId: `test_${Date.now()}`, mocked: true };
  }

  // Prefer HTTPS email API (works on Render free tier where outbound SMTP ports are blocked)
  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ from, to, subject: cleanSubject, html, text, replyTo: cleanReplyTo });
  }

  const mailTransporter = getTransporter();

  if (!mailTransporter) {
    console.log(`\n📧 [MOCK EMAIL] To: ${to}\nSubject: ${cleanSubject}\n${text || html?.substring(0, 500)}\n`);
    return { messageId: `mock_${Date.now()}`, mocked: true };
  }

  try {
    const mailOptions = {
      from,
      to,
      subject: cleanSubject,
      html,
      text
    };
    if (cleanReplyTo) {
      mailOptions.replyTo = cleanReplyTo;
    }

    const info = await mailTransporter.sendMail(mailOptions);
    console.log(`📧 Email sent via SMTP: ${info.messageId}`);
    return { ...info, provider: 'smtp' };
  } catch (error) {
    console.error('Email send error:', { code: error.code, message: error.message });
    console.log(`📧 [FALLBACK LOG] Email to ${to}: ${cleanSubject}`);
    return { messageId: `fallback_${Date.now()}`, error: error.message, failed: true, provider: 'smtp' };
  }
};

export default { getTransporter, getMailGenerator, sendEmail };
