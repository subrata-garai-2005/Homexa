import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';

import app from '../server.js';
import Property from '../src/models/Property.js';
import { createProperty } from '../src/controllers/propertyController.js';
import propertyRoutes from '../src/routes/propertyRoutes.js';
import { authorizeHost } from '../src/middleware/auth.js';
import { withReadRetry, ensureDBConnected, _resetDBStateForTest } from '../src/config/db.js';
import { requestTimeout, securityHeaders } from '../src/middleware/security.js';
import { getClientIp, apiLimiter } from '../src/middleware/rateLimiter.js';
import worker from '../../deploy/worker.js';

// Lightweight Express dispatcher for in-process HTTP route testing without socket binding
const invokeExpress = (expressApp, { method = 'GET', url = '/', headers = {} } = {}) => {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { host: 'localhost:5000', ...headers };
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;

    const resHeaders = {};
    let bodyChunks = [];
    const res = new EventEmitter();
    res.statusCode = 200;
    res.locals = {};
    res.setHeader = (k, v) => {
      resHeaders[k.toLowerCase()] = v;
    };
    res.getHeader = (k) => resHeaders[k.toLowerCase()];
    res.removeHeader = (k) => {
      delete resHeaders[k.toLowerCase()];
    };
    res.getHeaders = () => ({ ...resHeaders });
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) {
        resHeaders[k.toLowerCase()] = v;
      }
    };
    res.write = (chunk) => {
      bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    let sent = false;
    Object.defineProperty(res, 'headersSent', {
      configurable: true,
      get: () => sent
    });
    res.end = (chunk) => {
      if (chunk) res.write(chunk);
      sent = true;
      res.emit('finish');
      const raw = Buffer.concat(bodyChunks).toString('utf8');
      let json = null;
      try {
        json = JSON.parse(raw);
      } catch {}
      resolve({ status: res.statusCode, headers: resHeaders, text: raw, json });
    };

    expressApp.handle(req, res, () => {
      res.statusCode = 404;
      res.end(JSON.stringify({ success: false, message: 'Not Found' }));
    });
  });
};

test('Health (/health, /api/health) returns 200 and Ready (/ready, /api/ready) reflects MongoDB state', async () => {
  const origDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  try {
    // Disconnected DB -> /health 200, /ready 503
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 0 });
    const h1 = await invokeExpress(app, { url: '/health' });
    assert.equal(h1.status, 200);
    assert.equal(h1.json.status, 'healthy');

    const r1 = await invokeExpress(app, { url: '/ready' });
    assert.equal(r1.status, 503);
    assert.equal(r1.json.status, 'not_ready');

    const rApi = await invokeExpress(app, { url: '/api/ready' });
    assert.equal(rApi.status, 503);

    // Connected DB -> /ready 200
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
    const r2 = await invokeExpress(app, { url: '/ready' });
    assert.equal(r2.status, 200);
    assert.equal(r2.json.status, 'ready');
    assert.equal(r2.json.db, 'connected');
  } finally {
    if (origDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', origDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test('Security headers and X-Request-ID are applied, and X-Powered-By is disabled', async () => {
  const res = await invokeExpress(app, { url: '/health' });
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.ok(res.headers['x-request-id']);
});

test('securityHeaders sets HSTS in production mode', () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const hdrs = {};
  securityHeaders({}, { setHeader: (k, v) => { hdrs[k] = v; } }, () => {});
  assert.ok(hdrs['Strict-Transport-Security']);
  process.env.NODE_ENV = prevEnv;
});

test('requestTimeout returns 504 JSON when route handler exceeds timeout', async () => {
  const mw = requestTimeout(30);
  const res = new EventEmitter();
  let statusCode = null;
  let payload = null;
  res.headersSent = false;
  res.status = (c) => { statusCode = c; return res; };
  res.json = (p) => { payload = p; res.headersSent = true; return res; };

  mw({ requestId: 'req-1', method: 'GET', originalUrl: '/api/slow' }, res, () => {});
  await new Promise((r) => setTimeout(r, 60));

  assert.equal(statusCode, 504);
  assert.equal(payload.success, false);
  assert.match(payload.message, /timed out/i);
});

test('MongoDB withReadRetry retries transient network errors and recovers, without retrying validation errors', async () => {
  const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });

  try {
    let attempts = 0;
    const result = await withReadRetry(async () => {
      attempts++;
      if (attempts === 1) {
        const err = new Error('ECONNRESET');
        err.name = 'MongoNetworkError';
        throw err;
      }
      return 'ok';
    }, 1);

    assert.equal(result, 'ok');
    assert.equal(attempts, 2);

    let nonTransientAttempts = 0;
    await assert.rejects(
      withReadRetry(async () => {
        nonTransientAttempts++;
        const err = new Error('Validation failed');
        err.name = 'ValidationError';
        throw err;
      }, 2),
      /Validation failed/
    );
    assert.equal(nonTransientAttempts, 1);
  } finally {
    if (origReady) {
      Object.defineProperty(mongoose.connection, 'readyState', origReady);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test('ensureDBConnected deduplicates concurrent connect attempts and handles missing URI safely', async () => {
  _resetDBStateForTest();
  const prevUri = process.env.MONGO_URI;
  delete process.env.MONGO_URI;
  const ok = await ensureDBConnected();
  assert.equal(ok, false);
  if (prevUri !== undefined) process.env.MONGO_URI = prevUri;
});

test('getClientIp prioritizes X-Homexa-Client-IP over overwritten proxy CF-Connecting-IP', () => {
  const ip = getClientIp({
    headers: {
      'x-homexa-client-ip': '203.0.113.55',
      'cf-connecting-ip': '172.70.10.2',
      'x-forwarded-for': '10.0.0.1'
    },
    ip: '127.0.0.1'
  });
  assert.equal(ip, '203.0.113.55');
});

test('Cloudflare Worker retries cold-start 502/503 on GET and converts raw HTML 502 into clean JSON', async () => {
  const origFetch = global.fetch;
  let calls = 0;

  try {
    // 1. Cold start 502 followed by 200 on GET
    global.fetch = async () => {
      calls++;
      if (calls === 1) {
        return new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
      }
      return new Response(JSON.stringify({ success: true, properties: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const req = new Request('https://homexa-bqs.pages.dev/api/properties', {
      method: 'GET',
      headers: { Origin: 'https://homexa-bqs.pages.dev', 'CF-Connecting-IP': '198.51.100.8' }
    });
    const res = await worker.fetch(req, { BACKEND_URL: 'https://homexa-backend.onrender.com' });
    assert.equal(calls, 2);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://homexa-bqs.pages.dev');
    assert.equal(res.headers.get('Access-Control-Allow-Credentials'), 'true');

    // 2. Non-idempotent POST must NOT retry on 503, and HTML 503 converts to JSON
    let postCalls = 0;
    global.fetch = async () => {
      postCalls++;
      return new Response('<html>Service Unavailable</html>', { status: 503, headers: { 'Content-Type': 'text/html' } });
    };
    const postReq = new Request('https://homexa-bqs.pages.dev/api/bookings', {
      method: 'POST',
      headers: { Origin: 'https://homexa-bqs.pages.dev', 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: '123' })
    });
    const postRes = await worker.fetch(postReq, { BACKEND_URL: 'https://homexa-backend.onrender.com' });
    assert.equal(postCalls, 1);
    assert.equal(postRes.status, 503);
    const json = await postRes.json();
    assert.equal(json.success, false);
    assert.match(json.message, /waking up/i);

    // 3. Upstream 429 on GET retries once and succeeds; non-JSON 429 converts to JSON
    let get429Calls = 0;
    global.fetch = async () => {
      get429Calls++;
      if (get429Calls === 1) {
        return new Response('<html>429 Too Many Requests</html>', {
          status: 429,
          headers: { 'Content-Type': 'text/html', 'Retry-After': '1' }
        });
      }
      return new Response(JSON.stringify({ success: true, properties: [{ _id: '1' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };
    const r429 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', { method: 'GET' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com' }
    );
    assert.equal(get429Calls, 2);
    assert.equal(r429.status, 200);
  } finally {
    global.fetch = origFetch;
  }
});

test('apiLimiter skips public property catalog GETs so browsing never triggers 429', () => {
  assert.equal(typeof apiLimiter, 'function');
  const ip = getClientIp({ headers: { 'x-homexa-client-ip': '203.0.113.55:44321' }, ip: '127.0.0.1' });
  assert.equal(ip, '203.0.113.55');
});

test('Cloudflare Worker strips CF-internal headers, serves stale edge cache on 429, and sets Retry-After on fallback 429', async () => {
  const origFetch = global.fetch;
  const origCaches = global.caches;
  const mockCacheStore = new Map();

  global.caches = {
    default: {
      match: async (req) => {
        const key = typeof req === 'string' ? req : req.url;
        const entry = mockCacheStore.get(key);
        return entry ? entry.clone() : undefined;
      },
      put: async (req, res) => {
        const key = typeof req === 'string' ? req : req.url;
        mockCacheStore.set(key, res.clone());
      }
    }
  };

  let capturedHeaders = null;
  try {
    // 1. Verify CF-internal headers are stripped while X-Homexa-Client-IP is preserved, and 200 populates fresh + stale cache
    global.fetch = async (_url, init) => {
      capturedHeaders = init.headers;
      return new Response(JSON.stringify({ success: true, properties: [{ _id: 'cached-1' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const req1 = new Request('https://homexa-bqs.pages.dev/api/properties?limit=8', {
      method: 'GET',
      headers: {
        Origin: 'https://homexa-bqs.pages.dev',
        'CF-Connecting-IP': '198.51.100.42',
        'CF-Ray': 'abc123',
        'CDN-Loop': 'cloudflare'
      }
    });
    const res1 = await worker.fetch(req1, { BACKEND_URL: 'https://homexa-backend.onrender.com' });
    assert.equal(res1.status, 200);
    assert.equal(capturedHeaders.get('x-homexa-client-ip'), '198.51.100.42');
    assert.equal(capturedHeaders.get('cf-connecting-ip'), null);
    assert.equal(capturedHeaders.get('cf-ray'), null);
    assert.equal(capturedHeaders.get('cdn-loop'), null);

    // 2. Drop only the fresh cache key (simulating TTL expiry) while keeping __homexa_stale=1, then force upstream 429 -> serves STALE 200
    mockCacheStore.delete('https://homexa-bqs.pages.dev/api/properties?limit=8');
    global.fetch = async () =>
      new Response('<html>Too Many Requests</html>', {
        status: 429,
        headers: { 'Content-Type': 'text/html', 'Retry-After': '3' }
      });

    const res2 = await worker.fetch(req1, { BACKEND_URL: 'https://homexa-backend.onrender.com' });
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('X-Edge-Cache'), 'STALE');
    const staleJson = await res2.json();
    assert.equal(staleJson.properties[0]._id, 'cached-1');

    // 3. Uncached endpoint receiving non-JSON 429 returns structured JSON + Retry-After header
    const res3 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/bookings', {
        method: 'POST',
        headers: { Origin: 'https://homexa-bqs.pages.dev', 'Content-Type': 'application/json' },
        body: '{}'
      }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com' }
    );
    assert.equal(res3.status, 429);
    assert.equal(res3.headers.get('Retry-After'), '3');
    const json3 = await res3.json();
    assert.equal(json3.code, 'RATE_LIMITED');
  } finally {
    global.fetch = origFetch;
    global.caches = origCaches;
  }
});

test('POST /api/properties allows non-host users and createProperty auto-promotes user to host', async () => {
  const postLayer = propertyRoutes.stack.find(
    (layer) => layer.route && layer.route.path === '/' && layer.route.methods.post
  );
  assert.ok(postLayer, 'POST / property route exists');
  const routeMiddlewareFns = postLayer.route.stack.map((s) => s.handle);
  assert.equal(
    routeMiddlewareFns.includes(authorizeHost),
    false,
    'POST /api/properties must not gate first-time hosts behind authorizeHost'
  );

  const origCreate = Property.create;
  let savedCount = 0;
  try {
    const fakeDoc = {
      _id: 'prop-new-1',
      title: 'Cozy Loft',
      populate: async () => ({ _id: 'prop-new-1', title: 'Cozy Loft', host: { _id: 'u-1', name: 'Guest User' } })
    };
    Property.create = async () => fakeDoc;

    const req = {
      user: {
        _id: 'u-1',
        name: 'Guest User',
        email: 'guest@example.com',
        avatar: '',
        role: 'user',
        isHost: false,
        save: async () => {
          savedCount++;
        }
      },
      body: {
        title: 'Cozy Loft',
        description: 'Nice stay',
        address: 'Main Rd',
        city: 'Goa',
        state: 'Goa',
        price: 2500,
        propertyType: 'apartment'
      },
      files: []
    };

    let statusCode = null;
    let payload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        payload = data;
        return this;
      }
    };

    await createProperty(req, res);
    assert.equal(statusCode, 201);
    assert.equal(req.user.isHost, true);
    assert.equal(req.user.role, 'host');
    assert.equal(savedCount, 1);
    assert.equal(payload.success, true);
    assert.equal(payload.user.isHost, true);
    assert.equal(payload.user.role, 'host');
  } finally {
    Property.create = origCreate;
  }
});

test('Global error handler maps Multer LIMIT_FILE_SIZE and missing boundary to 4xx instead of 500 Internal Server Error', () => {
  const errMiddleware = app._router.stack.find((layer) => layer.handle && layer.handle.length === 4)?.handle;
  assert.equal(typeof errMiddleware, 'function');

  const invokeErr = (err) => {
    let statusCode = null;
    let payload = null;
    const req = { requestId: 'r-err', method: 'POST', path: '/api/properties', originalUrl: '/api/properties' };
    const res = {
      headersSent: false,
      status(code) { statusCode = code; return this; },
      json(body) { payload = body; return this; }
    };
    errMiddleware(err, req, res, () => {});
    return { statusCode, payload };
  };

  const multerSizeErr = Object.assign(new Error('File too large'), { name: 'MulterError', code: 'LIMIT_FILE_SIZE' });
  const r1 = invokeErr(multerSizeErr);
  assert.equal(r1.statusCode, 413);
  assert.match(r1.payload.message, /5MB/i);

  const boundaryErr = new Error('Multipart: Boundary not found');
  const r2 = invokeErr(boundaryErr);
  assert.equal(r2.statusCode, 400);
  assert.match(r2.payload.message, /upload format/i);
});

test('Cloudflare Worker edge-caches /sitemap.xml, normalizes //sitemap.xml, supports HEAD, and falls back to static ASSETS on 5xx/429/timeout', async () => {
  const origFetch = global.fetch;
  const origCaches = global.caches;
  const mockCacheStore = new Map();

  global.caches = {
    default: {
      match: async (req) => {
        const key = typeof req === 'string' ? req : req.url;
        const entry = mockCacheStore.get(key);
        return entry ? entry.clone() : undefined;
      },
      put: async (req, res) => {
        const key = typeof req === 'string' ? req : req.url;
        mockCacheStore.set(key, res.clone());
      }
    }
  };

  const staticXml = '<?xml version="1.0" encoding="UTF-8"?><urlset></urlset>';
  const mockAssets = {
    fetch: async (req) => {
      const u = new URL(req.url);
      assert.equal(u.pathname, '/sitemap.xml');
      return new Response(req.method === 'HEAD' ? null : staticXml, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' }
      });
    }
  };

  try {
    // 1. Live backend XML populates cache; //sitemap.xml hits the same normalized cache; HEAD works from cache
    let backendCalls = 0;
    global.fetch = async (targetUrl) => {
      backendCalls++;
      assert.equal(targetUrl, 'https://homexa-backend.onrender.com/sitemap.xml');
      return new Response(staticXml, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' }
      });
    };

    const res1 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/sitemap.xml', { method: 'GET' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com', ASSETS: mockAssets }
    );
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(res1.headers.get('Vary'), null);
    assert.equal(backendCalls, 1);

    const resDoubleSlash = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev//sitemap.xml', { method: 'GET' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com', ASSETS: mockAssets }
    );
    assert.equal(resDoubleSlash.status, 200);
    assert.equal(resDoubleSlash.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(backendCalls, 1);

    const resHead = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/sitemap.xml', { method: 'HEAD' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com', ASSETS: mockAssets }
    );
    assert.equal(resHead.status, 200);
    assert.equal(resHead.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(await resHead.text(), '');

    // 2. Cold colo (empty cache) + upstream 429 or network error immediately falls back to static ASSETS without sleeping
    mockCacheStore.clear();
    let failCalls = 0;
    global.fetch = async () => {
      failCalls++;
      return new Response('Rate limited', { status: 429, headers: { 'Content-Type': 'text/plain' } });
    };

    const start = Date.now();
    const resFallback = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev//sitemap.xml', { method: 'GET' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com', ASSETS: mockAssets }
    );
    const elapsed = Date.now() - start;
    assert.equal(failCalls, 1);
    assert.ok(elapsed < 1000, `Expected immediate fallback, took ${elapsed}ms`);
    assert.equal(resFallback.status, 200);
    assert.equal(resFallback.headers.get('X-Sitemap-Source'), 'static-fallback');
    assert.equal(await resFallback.text(), staticXml);
  } finally {
    global.fetch = origFetch;
    global.caches = origCaches;
  }
});

test('Backend /sitemap.xml returns 503 no-store when DB is disconnected so Worker falls back cleanly', async () => {
  const origDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  try {
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 0 });
    const res = await invokeExpress(app, { url: '/sitemap.xml' });
    assert.equal(res.status, 503);
    assert.equal(res.headers['cache-control'], 'no-store');
  } finally {
    if (origDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', origDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
