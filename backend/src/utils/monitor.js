import { logger } from './logger.js';

const lastAlertByKey = new Map();
const ALERT_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes per alert key to prevent webhook floods

/**
 * Sends a throttled operational alert to ALERT_WEBHOOK_URL (Slack/Discord/generic JSON webhook).
 * Never throws or logs the webhook URL itself.
 */
export const sendAlert = async (key, title, details = {}, severity = 'warning') => {
  const now = Date.now();
  const prev = lastAlertByKey.get(key) || 0;
  if (now - prev < ALERT_COOLDOWN_MS) {
    return { sent: false, reason: 'throttled' };
  }
  lastAlertByKey.set(key, now);

  logger.warn(`ALERT [${severity}]: ${title}`, { alertKey: key, ...details });

  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (!webhookUrl) {
    return { sent: false, reason: 'no_webhook_configured' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const payload = {
      service: 'homexa-backend',
      env: process.env.NODE_ENV || 'development',
      severity,
      title,
      key,
      details,
      timestamp: new Date().toISOString(),
      // Compatible with Slack/Discord webhooks that read `text` or `content`
      text: `[${severity.toUpperCase()}] Homexa (${process.env.NODE_ENV || 'dev'}): ${title}`
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timer);
    return { sent: res.ok, status: res.status };
  } catch (err) {
    logger.error('Failed to deliver monitoring alert webhook', { alertKey: key, errMessage: err.message });
    return { sent: false, reason: 'delivery_error' };
  }
};

export const resetAlertThrottleForTest = () => {
  lastAlertByKey.clear();
};

export default { sendAlert, resetAlertThrottleForTest };
