import crypto from 'crypto';
import { logger } from '../utils/logger.js';

export const requestContext = (req, res, next) => {
  const incomingId = req.headers['x-request-id'];
  req.requestId = (incomingId && String(incomingId).slice(0, 64)) || crypto.randomUUID();
  res.setHeader('X-Request-ID', req.requestId);

  const start = Date.now();
  res.on('finish', () => {
    // Skip noisy health check logs in production unless failing
    if ((req.path === '/health' || req.path === '/api/health' || req.path === '/ready' || req.path === '/api/ready') && res.statusCode < 400) {
      return;
    }
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('http_request', {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start
    });
  });

  next();
};

export const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
};

export const requestTimeout = (timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS) || 25000) => {
  return (req, res, next) => {
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        logger.error('Request timed out', {
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          timeoutMs
        });
        res.status(504).json({
          success: false,
          message: 'Request timed out. Please try again.'
        });
      }
    }, timeoutMs);

    const cleanup = () => clearTimeout(timer);
    res.on('finish', cleanup);
    res.on('close', cleanup);
    next();
  };
};

export const validateStartupEnv = () => {
  const missingCritical = [];
  if (!process.env.MONGO_URI) missingCritical.push('MONGO_URI');
  if (!process.env.JWT_SECRET) missingCritical.push('JWT_SECRET');

  if (missingCritical.length > 0) {
    const msg = `Missing critical environment variables: ${missingCritical.join(', ')}`;
    if (process.env.NODE_ENV === 'production') {
      logger.error(msg);
      throw new Error(msg);
    } else {
      logger.warn(msg);
    }
  }

  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    logger.warn('JWT_SECRET is shorter than 32 characters; rotate to a strong >=32-char secret in production.');
  }
  if (process.env.NODE_ENV === 'production' && !process.env.FRONTEND_URL) {
    logger.warn('FRONTEND_URL is not set; email links and canonical fallback may use default origin.');
  }
};
