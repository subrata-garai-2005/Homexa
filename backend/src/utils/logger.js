const REDACTED_KEYS = new Set([
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'set-cookie',
  'secret',
  'jwt_secret',
  'mongo_uri',
  'razorpay_key_secret',
  'razorpay_webhook_secret',
  'resend_api_key',
  'imagekit_private_key',
  'openai_api_key',
  'alert_webhook_url',
  'proxy_secret'
]);

const redactValue = (val, depth = 0) => {
  if (val == null || depth > 4) return val;
  if (Array.isArray(val)) return val.map(v => redactValue(v, depth + 1));
  if (typeof val !== 'object') return val;

  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else if (v instanceof Error) {
      out[k] = { name: v.name, message: v.message };
    } else if (typeof v === 'object') {
      out[k] = redactValue(v, depth + 1);
    } else {
      out[k] = v;
    }
  }
  return out;
};

const emit = (level, message, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'homexa-backend',
    env: process.env.NODE_ENV || 'development',
    message,
    ...redactValue(meta)
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
};

export const logger = {
  info: (message, meta) => emit('info', message, meta),
  warn: (message, meta) => emit('warn', message, meta),
  error: (message, meta) => emit('error', message, meta)
};

export default logger;
