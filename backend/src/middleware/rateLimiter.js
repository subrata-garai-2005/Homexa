import crypto from 'crypto';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const isDev = process.env.NODE_ENV !== 'production';

const isLoopbackIp = (ip) =>
  ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';

const stripPort = (rawIp) => {
  const ip = String(rawIp || '').trim();
  // Strip port from IPv4:port (e.g. 203.0.113.1:54321) without mangling IPv6
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    return ip.split(':')[0];
  }
  return ip;
};

export const isTrustedWorkerProxy = (req) => {
  const expectedSecret = String(process.env.PROXY_SECRET || '').trim();
  if (!expectedSecret) return false;
  const provided = String(req.headers?.['x-homexa-proxy-secret'] || '').trim();
  if (!provided || provided.length !== expectedSecret.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expectedSecret, 'utf8'));
  } catch {
    return false;
  }
};

/**
 * Extracts real client IP address across various proxies (Cloudflare Worker, Render, AWS ALB, Nginx).
 * Trusts X-Homexa-Client-IP ONLY when PROXY_SECRET is configured and X-Homexa-Proxy-Secret matches;
 * otherwise falls back to Express req.ip (derived from trust proxy: 1).
 */
export const getClientIp = (req) => {
  // 1. Custom header set by Cloudflare Worker from visitor's CF-Connecting-IP
  const workerClientIp = req.headers?.['x-homexa-client-ip'];
  if (workerClientIp && String(workerClientIp).trim() && isTrustedWorkerProxy(req)) {
    return stripPort(String(workerClientIp).split(',')[0]);
  }
  // 2. Express req.ip (computed safely from trust proxy: 1)
  if (req.ip) {
    return stripPort(req.ip);
  }
  // 3. Socket remote address fallback
  return stripPort(req.socket?.remoteAddress || '127.0.0.1');
};

const safeIpKey = (req) => {
  const ip = getClientIp(req);
  try {
    return ipKeyGenerator(ip);
  } catch {
    return 'unknown';
  }
};

const isPublicCatalogRead = (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const path = req.path || '';
  return (
    path === '/health' ||
    path === '/api/health' ||
    path === '/ready' ||
    path === '/api/ready' ||
    path === '/properties' ||
    /^\/properties\/[a-f0-9]{24}$/i.test(path) ||
    path.startsWith('/bookings/booked-dates/') ||
    path === '/bookings/availability'
  );
};

/**
 * 1. General API Rate Limiter
 * - Protects write/private endpoints against abuse while never throttling normal property browsing.
 * - Preflight OPTIONS, health/readiness, public catalog GETs, and local dev loopback are exempt.
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 10000 : 3000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    if (isPublicCatalogRead(req)) return true;
    if (isDev && isLoopbackIp(getClientIp(req))) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.'
  }
});

/**
 * 2. Auth Limiter (Brute-force protection for sensitive POST /login and POST /register)
 * - Only applied to login and register endpoints, NOT wishlist, profile, or refresh.
 * - Successful attempts do not penalize users (skipSuccessfulRequests: true).
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    if (isDev && isLoopbackIp(getClientIp(req))) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: 'Too many login or registration attempts. Please try again after 15 minutes.'
  }
});

/**
 * 3. Contact Form Limiter (Prevents email-bombing / Resend quota exhaustion)
 */
export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: isDev ? 100 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    if (isDev && isLoopbackIp(getClientIp(req))) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: 'Too many contact messages submitted. Please try again later.'
  }
});

/**
 * 4. Password Change Limiter (Prevents guessing currentPassword using a stolen token)
 */
export const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    if (isDev && isLoopbackIp(getClientIp(req))) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: 'Too many password change attempts. Please try again after 15 minutes.'
  }
});

/**
 * 5. Refresh Session Limiter (Prevents abusive hammering of /api/auth/refresh)
 */
export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 500 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    if (isDev && isLoopbackIp(getClientIp(req))) {
      return true;
    }
    return false;
  },
  message: {
    success: false,
    message: 'Too many session refresh attempts. Please wait a few minutes and try again.'
  }
});
