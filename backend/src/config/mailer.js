const sanitizeHeaderValue = (value = '') =>
  String(value).replace(/[\r\n]+/g, ' ').trim();

export const getDefaultFromAddress = () => {
  if (process.env.EMAIL_FROM) return sanitizeHeaderValue(process.env.EMAIL_FROM);
  if (process.env.RESEND_API_KEY) return 'Homexa <onboarding@resend.dev>';
  return 'Homexa <noreply@homexa.com>';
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

  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ from, to, subject: cleanSubject, html, text, replyTo: cleanReplyTo });
  }

  console.log(`\n📧 [MOCK EMAIL] To: ${to}\nSubject: ${cleanSubject}\n${text || html?.substring(0, 500)}\n`);
  return { messageId: `mock_${Date.now()}`, mocked: true };
};

export default { getDefaultFromAddress, sendEmail };
