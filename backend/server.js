import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import fs from 'fs';
import zlib from 'zlib';

const frontendDistPath = path.join(__dirname, '../frontend/dist');

import connectDB, { closeDB, ensureDBConnected } from './src/config/db.js';
import Property from './src/models/Property.js';
import {
  PERMANENT_REDIRECTS,
  getSiteUrl,
  injectSeoIntoHtml,
  isNoindexPath,
  resolveRouteSeo
} from './src/utils/seo.js';

import authRoutes from './src/routes/authRoutes.js';
import propertyRoutes from './src/routes/propertyRoutes.js';
import bookingRoutes from './src/routes/bookingRoutes.js';
import paymentRoutes from './src/routes/paymentRoutes.js';
import aiRoutes from './src/routes/aiRoutes.js';
import contactRoutes from './src/routes/contactRoutes.js';
import adminRoutes from './src/routes/adminRoutes.js';
import seoRoutes from './src/routes/seoRoutes.js';
import { apiLimiter } from './src/middleware/rateLimiter.js';
import { requestContext, securityHeaders, requestTimeout, validateStartupEnv } from './src/middleware/security.js';
import { logger } from './src/utils/logger.js';
import { sendAlert } from './src/utils/monitor.js';
import { bootstrapAdmin } from './src/utils/bootstrapAdmin.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Security: Disable X-Powered-By header & apply hardened HTTP headers
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(requestContext);

// Trust the immediate reverse proxy hop (Cloudflare / Render / Nginx) without trusting arbitrary proxy chains
app.set('trust proxy', 1);

// Normalize trailing slashes: 301 permanent redirect /path/ to /path (exclude root '/')
app.use((req, res, next) => {
  if (req.path.length > 1 && req.path.endsWith('/')) {
    const query = req.url.slice(req.path.length);
    const safePath = req.path.replace(/\/{2,}/g, '/').slice(0, -1) || '/';
    return res.redirect(301, safePath + query);
  }
  const redirectTarget = PERMANENT_REDIRECTS.get(req.path);
  if (redirectTarget && (req.method === 'GET' || req.method === 'HEAD')) {
    const query = req.url.slice(req.path.length);
    return res.redirect(301, redirectTarget + query);
  }
  next();
});

// Block any attempt to access sensitive files (.env, .git, backups, worker configs), including URL-encoded probes
app.use((req, res, next) => {
  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid request path' });
  }
  const normalized = decodedPath.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (
    /(^|\/)\./.test(normalized) ||
    /^\/(_worker\.js|_headers|_redirects)$/i.test(normalized) ||
    /\.(env|sql|bak|dump|old|orig|log|pem|key|crt|p12|swp)$/i.test(normalized)
  ) {
    return res.status(403).json({ success: false, message: 'Access forbidden' });
  }
  next();
});

// Request timeout guard
app.use(requestTimeout());

// Middleware - Allowlist CORS policy for configured frontend origins
const getAllowedOrigins = () => {
  const allowed = new Set();
  const raw = [process.env.FRONTEND_URL, process.env.ALLOWED_ORIGINS].filter(Boolean).join(',');
  for (const entry of raw.split(',')) {
    const trimmed = entry.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
    allowed.add('http://localhost:4173');
    allowed.add('http://127.0.0.1:4173');
  }
  return allowed;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = origin.trim().replace(/\/+$/, '');
    if (getAllowedOrigins().has(normalized)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'X-Idempotency-Key'],
  exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset']
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ 
  limit: '1mb',
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Apply X-Robots-Tag: noindex, nofollow and gzip/brotli compression on API responses
app.use('/api', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding || req.method === 'HEAD') return next();
  const useBrotli = /\bbr\b/i.test(acceptEncoding);
  const useGzip = /\bgzip\b/i.test(acceptEncoding);
  if (!useBrotli && !useGzip) return next();

  const origSend = res.send.bind(res);
  res.send = (body) => {
    if (
      res.headersSent ||
      res.destroyed ||
      req.fresh ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding')
    ) {
      return origSend(body);
    }
    const contentType = String(res.getHeader('Content-Type') || '');
    const isTextLike = /json|text|xml|javascript/i.test(contentType);
    const isCompressible =
      isTextLike ||
      typeof body === 'string' ||
      (body && typeof body === 'object' && !Buffer.isBuffer(body));
    if (!isCompressible) return origSend(body);

    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    if (buf.length < 1024) return origSend(body);

    const compress = useBrotli ? zlib.brotliCompress : zlib.gzip;
    compress(buf, (err, compressed) => {
      if (res.headersSent || res.destroyed) return;
      if (err || !compressed) {
        return origSend(body);
      }
      res.setHeader('Content-Encoding', useBrotli ? 'br' : 'gzip');
      res.append('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      return origSend(compressed);
    });
    return res;
  };
  next();
});

// Health (liveness) & Readiness (DB-backed) endpoints at both root and /api
const handleHealth = (req, res) => {
  res.status(200).json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptime: Math.round(process.uptime())
  });
};

const handleReady = (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res.status(isDbConnected ? 200 : 503).json({
    success: isDbConnected,
    status: isDbConnected ? 'ready' : 'not_ready',
    db: isDbConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
};

app.get(['/health', '/api/health'], handleHealth);
app.get(['/ready', '/api/ready'], handleReady);

// Routes
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: '🏡 Homexa API is running!',
    version: '1.0.0'
  });
});

// Apply general API rate limiting
app.use('/api', apiLimiter);
app.use(seoRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/admin', adminRoutes);

// Serve frontend build if dist folder exists (Single-port fullstack deployment)
if (fs.existsSync(frontendDistPath)) {
  const HASHED_ASSET_RE = /-[A-Za-z0-9_-]{8,}\.(js|css|mjs|woff2?|png|jpe?g|webp|avif|gif)$/i;
  app.use(
    express.static(frontendDistPath, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res, filePath) => {
        if (/[\\/]fonts[\\/]/i.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        } else if (/[\\/]assets[\\/]/i.test(filePath)) {
          const baseName = path.basename(filePath);
          if (HASHED_ASSET_RE.test(baseName)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
          }
        }
      }
    })
  );

  // SPA fallback with dynamic route SEO metadata, JSON-LD, and accurate 200/404 status
  const STATIC_ASSET_EXT_RE = /\.(js|css|mjs|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|eot|json|txt|xml|pdf)$/i;
  app.get('*', async (req, res, next) => {
    if (req.originalUrl.startsWith('/api')) {
      return next();
    }
    if (STATIC_ASSET_EXT_RE.test(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.status(404).type('text/plain').send('Not Found');
    }
    const indexPath = path.join(frontendDistPath, 'index.html');
    if (!fs.existsSync(indexPath)) {
      return res.status(404).send('Frontend build index.html not found');
    }

    try {
      const htmlTemplate = fs.readFileSync(indexPath, 'utf8');
      const siteUrl = getSiteUrl(req);
      let property = null;

      const propMatch = req.path.match(/^\/properties\/([^/]+)$/);
      if (propMatch) {
        const propId = propMatch[1];
        if (mongoose.Types.ObjectId.isValid(propId)) {
          const dbReady =
            mongoose.connection.readyState === 1 || (await ensureDBConnected().catch(() => false));
          if (dbReady) {
            property = await Property.findOne({
              _id: propId,
              isAvailable: true,
              $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
            })
              .select('_id title description price priceUnit propertyType location images rating')
              .lean();
          }
        }
      }

      const searchParams = new URLSearchParams(req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : '');
      const seo = resolveRouteSeo(req.path, searchParams, siteUrl, property);
      const renderedHtml = injectSeoIntoHtml(
        htmlTemplate,
        seo,
        process.env.GOOGLE_SITE_VERIFICATION || ''
      );

      if (isNoindexPath(req.path) || seo.robots.includes('noindex')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(seo.statusCode).send(renderedHtml);
    } catch {
      return res.sendFile(indexPath);
    }
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: '🏡 Homexa API is running! (Frontend build not found. Please run "npm run build" in frontend folder)',
    });
  });
}

// 404 for remaining unhandled routes
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let message = err.message || 'Internal Server Error';
  let statusCode = err.statusCode || 500;

  if (err.code === 11000) {
    message = 'Duplicate field value entered';
    statusCode = 400;
  }

  if (err.name === 'CastError') {
    message = 'Resource not found';
    statusCode = 404;
  }

  if (err.name === 'ValidationError') {
    message = Object.values(err.errors).map(e => e.message).join(', ');
    statusCode = 400;
  }

  if (err.code === 'INVALID_IMAGE_TYPE' || (err.message && /Only (image|JPEG)|SVG files|Unsupported file extension|Invalid image|does not match/i.test(err.message))) {
    statusCode = 400;
  }

  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Each photo must be 5MB or smaller.';
      statusCode = 413;
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = 'You can upload up to 10 photos at a time.';
      statusCode = 400;
    } else {
      statusCode = 400;
    }
  }

  if (err.message && (err.message.includes('Multipart: Boundary not found') || err.message.includes('Unexpected end of form'))) {
    message = 'Invalid upload format. Please try again.';
    statusCode = 400;
  }

  if (err.type === 'entity.parse.failed') {
    message = 'Invalid JSON request body.';
    statusCode = 400;
  }

  if (err.type === 'entity.too.large') {
    message = 'Request payload is too large.';
    statusCode = 413;
  }

  logger.error('unhandled_route_error', {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    errName: err.name,
    errMessage: message
  });

  if (statusCode >= 500) {
    sendAlert('http_5xx', `Server error on ${req.method} ${req.path}`, { statusCode, requestId: req.requestId }, 'error').catch(() => {});
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Internal Server Error' : message,
    requestId: req.requestId,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

let serverInstance = null;

export const startServer = async () => {
  validateStartupEnv();
  await connectDB();
  if (mongoose.connection.readyState === 1) {
    await bootstrapAdmin().catch((err) => {
      logger.warn('Admin bootstrap failed during startup', { errMessage: err.message });
    });
  }

  serverInstance = app.listen(PORT, '0.0.0.0', () => {
    logger.info('Homexa Backend Started', {
      port: PORT,
      db: mongoose.connection.readyState === 1 ? 'connected' : 'connecting'
    });
  });

  serverInstance.keepAliveTimeout = 65000;
  serverInstance.headersTimeout = 66000;
  return serverInstance;
};

const gracefulShutdown = async (signal) => {
  logger.warn(`Received ${signal}, initiating graceful shutdown...`);
  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref?.();

  try {
    if (serverInstance) {
      await new Promise((resolve) => serverInstance.close(resolve));
    }
    await closeDB();
    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown', { errMessage: err.message });
    process.exit(1);
  }
};

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? reason.message : String(reason);
    logger.error('Unhandled Promise Rejection', { errMessage: msg });
    sendAlert('unhandled_rejection', 'Unhandled Promise Rejection in backend', { errMessage: msg }, 'critical').catch(() => {});
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception', { errMessage: err.message });
    sendAlert('uncaught_exception', 'Uncaught Exception in backend', { errMessage: err.message }, 'critical').catch(() => {});
    gracefulShutdown('uncaughtException');
  });

  startServer().catch((err) => {
    logger.error('Startup failed', { errMessage: err.message });
    process.exit(1);
  });
}

export { app };
export default app;
