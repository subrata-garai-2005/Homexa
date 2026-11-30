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

/**
 * Extracts real client IP address across various proxies (Cloudflare Worker, Render, AWS ALB, Nginx).
 * Prefers X-Homexa-Client-IP forwarded by our Cloudflare Pages Worker before Render's proxy overwrites CF-Connecting-IP.
 */
export const getClientIp = (req) => {
  // 1. Custom header set by Cloudflare Worker from visitor's CF-Connecting-IP
  const workerClientIp = req.headers['x-homexa-client-ip'];
  if (workerClientIp && String(workerClientIp).trim()) {
    return stripPort(String(workerClientIp).split(',')[0]);
  }
  // 2. X-Forwarded-For header (first entry is original client)
  if (req.headers['x-forwarded-for']) {
    const list = String(req.headers['x-forwarded-for']).split(',');
    if (list.length > 0 && list[0].trim()) {
      return stripPort(list[0]);
    }
  }
  // 3. Real IP header (Reverse proxy / Nginx)
  if (req.headers['x-real-ip']) {
    return stripPort(req.headers['x-real-ip']);
  }
  // 4. Cloudflare connecting IP
  if (req.headers['cf-connecting-ip']) {
    return stripPort(req.headers['cf-connecting-ip']);
  }
  // 5. Express req.ip or socket
  return stripPort(req.ip || req.socket?.remoteAddress || '127.0.0.1');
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
    path.startsWith('/properties/') ||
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
