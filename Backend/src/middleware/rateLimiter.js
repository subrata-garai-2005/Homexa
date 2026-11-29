import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const isDev = process.env.NODE_ENV !== 'production';

const isLoopbackIp = (ip) =>
  ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';

/**
 * Extracts real client IP address across various proxies (Cloudflare Worker, Render, AWS ALB, Nginx).
 * Prefers X-Homexa-Client-IP forwarded by our Cloudflare Pages Worker before Render's proxy overwrites CF-Connecting-IP.
 */
export const getClientIp = (req) => {
  // 1. Custom header set by Cloudflare Worker from visitor's CF-Connecting-IP
  const workerClientIp = req.headers['x-homexa-client-ip'];
  if (workerClientIp && String(workerClientIp).trim()) {
    return String(workerClientIp).split(',')[0].trim();
  }
  // 2. X-Forwarded-For header (first entry is original client)
  if (req.headers['x-forwarded-for']) {
    const list = String(req.headers['x-forwarded-for']).split(',');
    if (list.length > 0 && list[0].trim()) {
      return list[0].trim();
    }
  }
  // 3. Real IP header (Reverse proxy / Nginx)
  if (req.headers['x-real-ip']) {
    return String(req.headers['x-real-ip']).trim();
  }
  // 4. Cloudflare connecting IP
  if (req.headers['cf-connecting-ip']) {
    return String(req.headers['cf-connecting-ip']).trim();
  }
  // 5. Express req.ip or socket
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
};

const safeIpKey = (req) => {
  const ip = getClientIp(req);
  return ipKeyGenerator(ip);
};

/**
 * 1. General API Rate Limiter
 * - Production: 3,000 requests per 15 minutes per visitor IP (supports rich SPA navigation & avoids shared proxy throttling).
 * - Development: 10,000 requests per 15 mins (avoids throttling developers/testers).
 * - Preflight OPTIONS, health check, and local dev loopback are exempt.
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 10000 : 3000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: safeIpKey,
  validate: { xForwardedForHeader: false, default: true },
  skip: (req) => {
    // Exempt CORS preflight
    if (req.method === 'OPTIONS') return true;
    // Exempt health check
    if (req.path === '/health' || req.path === '/api/health') return true;
    // In local dev, skip rate limit for loopback addresses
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
 * - Only applied to login and register endpoints, NOT wishlist or profile.
 * - Successful attempts do not penalize users (skipSuccessfulRequests: true).
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 30, // 30 attempts per 15 mins in production, generous in dev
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
