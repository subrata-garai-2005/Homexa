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

const frontendDistPath = path.join(__dirname, '../frontend/dist');

import connectDB, { closeDB } from './src/config/db.js';

import authRoutes from './src/routes/authRoutes.js';
import propertyRoutes from './src/routes/propertyRoutes.js';
import bookingRoutes from './src/routes/bookingRoutes.js';
import paymentRoutes from './src/routes/paymentRoutes.js';
import aiRoutes from './src/routes/aiRoutes.js';
import Property from './src/models/Property.js';
import { apiLimiter } from './src/middleware/rateLimiter.js';
import { requestContext, securityHeaders, requestTimeout, validateStartupEnv } from './src/middleware/security.js';
import { getBaseUrl, prerenderRoute } from './src/utils/seoPrerender.js';
import { logger } from './src/utils/logger.js';
import { sendAlert } from './src/utils/monitor.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Security: Disable X-Powered-By header & apply hardened HTTP headers
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(requestContext);

// Trust reverse proxies (Cloudflare, Render, Nginx, Load Balancers) to read client IP accurately
app.set('trust proxy', true);

// Normalize trailing slashes: 301 permanent redirect /path/ to /path (exclude root '/')
app.use((req, res, next) => {
  if (req.path.length > 1 && req.path.endsWith('/')) {
    const query = req.url.slice(req.path.length);
    const safePath = req.path.replace(/\/{2,}/g, '/').slice(0, -1) || '/';
    return res.redirect(301, safePath + query);
  }
  next();
});

// Block any attempt to access sensitive files (.env, .git, etc.)
app.use((req, res, next) => {
  if (req.path.startsWith('/.') || req.path.includes('/.')) {
    return res.status(403).json({ success: false, message: 'Access forbidden' });
  }
  next();
});

// Request timeout guard
app.use(requestTimeout());

// Middleware - Dynamic CORS policy for seamless fullstack deployment across Cloudflare Pages, Render, and custom domains
const corsOptions = {
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset']
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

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
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      properties: '/api/properties',
      bookings: '/api/bookings',
      payments: '/api/payments',
      ai: '/api/ai'
    },
    docs: 'See README for API documentation'
  });
});

// Apply general API rate limiting
app.use('/api', apiLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/ai', aiRoutes);

// Google Search Console verification route
app.get('/google7777e5ba595168f6.html', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.status(200).send('google-site-verification: google7777e5ba595168f6.html');
});

// Reject any non-existent google verification requests with 404 (required by Google Search Console security check)
app.get('/google*.html', (req, res) => {
  res.status(404).send('Not Found');
});

// Bing Webmaster Tools verification route
app.get('/BingSiteAuth.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.status(200).send('<?xml version="1.0"?>\n<users>\n\t<user>C7030712442E8CCEB8BC27BEBAC17BF4</user>\n</users>');
});


// Dynamic robots.txt
app.get(['/robots.txt', '//robots.txt'], (req, res) => {
  const baseUrl = getBaseUrl(req);

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(
`# https://www.robotstxt.org/robotstxt.html
User-agent: *
Allow: /
Allow: /properties
Allow: /map

# Disallow private and authenticated pages
Disallow: /bookings
Disallow: /bookings/*
Disallow: /profile
Disallow: /wishlist
Disallow: /host
Disallow: /host/*
Disallow: /login
Disallow: /register
Disallow: /api/

# Sitemap location
Sitemap: ${baseUrl}/sitemap.xml
`
  );
});

// Dynamic sitemap.xml
app.get(['/sitemap.xml', '//sitemap.xml'], async (req, res) => {
  try {
    const baseUrl = getBaseUrl(req);
    const today = new Date().toISOString().split('T')[0];

    if (mongoose.connection?.readyState !== 1) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).send('Database unavailable for dynamic sitemap');
    }

    let properties = [];
    try {
      properties = await Property.find({ isAvailable: { $ne: false } }, '_id updatedAt')
        .lean()
        .maxTimeMS(2000);
    } catch (err) {
      console.warn('Could not query properties for sitemap:', err.message);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).send('Database query failed for dynamic sitemap');
    }

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/properties</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/map</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`;

    properties.forEach(p => {
      const pMod = p.updatedAt ? new Date(p.updatedAt).toISOString().split('T')[0] : today;
      xml += `
  <url>
    <loc>${baseUrl}/properties/${p._id}</loc>
    <lastmod>${pMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
    });

    xml += '\n</urlset>';

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (error) {
    console.error('Error generating dynamic sitemap:', error);
    res.status(500).send('Error generating sitemap');
  }
});

// XSL Stylesheet for humans viewing sitemap in Chrome/Firefox
app.get('/sitemap.xsl', (req, res) => {
  res.setHeader('Content-Type', 'text/xsl; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:html="http://www.w3.org/TR/REC-html40"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
      <head>
        <title>XML Sitemap | Homexa</title>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <style type="text/css">
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #1f2937;
            background: #f9fafb;
            margin: 0;
            padding: 30px 16px;
          }
          .container {
            max-width: 980px;
            margin: 0 auto;
            background: #ffffff;
            border-radius: 12px;
            padding: 28px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08);
          }
          h1 {
            color: #111827;
            font-size: 24px;
            margin: 0 0 8px 0;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          p.desc {
            color: #6b7280;
            font-size: 14px;
            margin-bottom: 24px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 13px;
          }
          th {
            background: #f3f4f6;
            color: #374151;
            font-weight: 600;
            text-align: left;
            padding: 10px 14px;
            border-bottom: 2px solid #e5e7eb;
          }
          td {
            padding: 10px 14px;
            border-bottom: 1px solid #f3f4f6;
            color: #4b5563;
          }
          tr:hover td {
            background: #f9fafb;
          }
          a {
            color: #FF385C;
            text-decoration: none;
            word-break: break-all;
          }
          a:hover {
            text-decoration: underline;
          }
          .badge {
            background: #fee2e2;
            color: #b91c1c;
            padding: 2px 8px;
            border-radius: 9999px;
            font-weight: 600;
            font-size: 11px;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🏡 Homexa XML Sitemap</h1>
          <p class="desc">This XML sitemap is generated dynamically for Google, Bing, and search engines. It contains <xsl:value-of select="count(sitemap:urlset/sitemap:url)"/> indexed URLs.</p>
          <table>
            <thead>
              <tr>
                <th>URL</th>
                <th>Priority</th>
                <th>Change Frequency</th>
                <th>Last Modified</th>
              </tr>
            </thead>
            <tbody>
              <xsl:for-each select="sitemap:urlset/sitemap:url">
                <tr>
                  <td>
                    <xsl:variable name="itemURL">
                      <xsl:value-of select="sitemap:loc"/>
                    </xsl:variable>
                    <a href="{$itemURL}">
                      <xsl:value-of select="sitemap:loc"/>
                    </a>
                  </td>
                  <td><span class="badge"><xsl:value-of select="sitemap:priority"/></span></td>
                  <td><xsl:value-of select="sitemap:changefreq"/></td>
                  <td><xsl:value-of select="sitemap:lastmod"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`);
});



// Serve frontend build if dist folder exists (Single-port fullstack deployment)
if (fs.existsSync(frontendDistPath)) {
  // Serve static assets without intercepting root '/'
  app.use(express.static(frontendDistPath, { index: false }));

  // Dynamic SEO Pre-rendering & HTML handler for all client-side routes
  app.get('*', async (req, res, next) => {
    if (req.originalUrl.startsWith('/api')) {
      return next();
    }
    try {
      const indexPath = path.join(frontendDistPath, 'index.html');
      if (!fs.existsSync(indexPath)) {
        return res.status(404).send('Frontend build index.html not found');
      }

      const rawHtml = fs.readFileSync(indexPath, 'utf-8');
      const { html: renderedHtml, statusCode = 200 } = await prerenderRoute(req, rawHtml);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        statusCode === 404
          ? 'no-cache, no-store, must-revalidate'
          : 'public, max-age=120, stale-while-revalidate=600'
      );
      return res.status(statusCode).send(renderedHtml);
    } catch (err) {
      console.error('Error in SEO prerender handler:', err);
      return res.sendFile(path.join(frontendDistPath, 'index.html'));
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

  if (err.message && err.message.includes('Only image files')) {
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
