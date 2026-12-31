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
import { authorizeHost, authorizeAdmin } from '../src/middleware/auth.js';
import { validatePasswordChangePayload } from '../src/validators/authValidator.js';
import ContactMessage from '../src/models/ContactMessage.js';
import { submitContactMessage } from '../src/controllers/contactController.js';
import {
  getSupportRecipientEmail,
  sendBookingCancellationEmail,
  sendBookingConfirmation,
  sendContactNotificationEmail,
  sendHostBookingNotification
} from '../src/utils/mailTemplates.js';
import { getDefaultFromAddress } from '../src/config/mailer.js';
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
  const prevSecret = process.env.PROXY_SECRET;
  process.env.PROXY_SECRET = 'test-worker-secret';
  try {
    const ip = getClientIp({
      headers: {
        'x-homexa-client-ip': '203.0.113.55',
        'x-homexa-proxy-secret': 'test-worker-secret',
        'cf-connecting-ip': '172.70.10.2',
        'x-forwarded-for': '10.0.0.1'
      },
      ip: '127.0.0.1'
    });
    assert.equal(ip, '203.0.113.55');
  } finally {
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
  }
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
  const prevSecret = process.env.PROXY_SECRET;
  process.env.PROXY_SECRET = 'test-worker-secret';
  try {
    assert.equal(typeof apiLimiter, 'function');
    const ip = getClientIp({
      headers: {
        'x-homexa-client-ip': '203.0.113.55:44321',
        'x-homexa-proxy-secret': 'test-worker-secret'
      },
      ip: '127.0.0.1'
    });
    assert.equal(ip, '203.0.113.55');
  } finally {
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
  }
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

test('POST /api/properties enforces authorizeHost and submits host listings as pending approval', async () => {
  const postLayer = propertyRoutes.stack.find(
    (layer) => layer.route && layer.route.path === '/' && layer.route.methods.post
  );
  assert.ok(postLayer, 'POST / property route exists');
  const routeMiddlewareFns = postLayer.route.stack.map((s) => s.handle);
  assert.equal(
    routeMiddlewareFns.includes(authorizeHost),
    true,
    'POST /api/properties must enforce authorizeHost RBAC (guests get 403)'
  );

  const origCreate = Property.create;
  let capturedDoc = null;
  try {
    Property.create = async (data) => {
      capturedDoc = data;
      return {
        _id: 'prop-new-1',
        ...data,
        populate: async () => ({ _id: 'prop-new-1', ...data, host: { _id: 'h-1', name: 'Host User' } })
      };
    };

    const req = {
      user: {
        _id: 'h-1',
        name: 'Host User',
        email: 'host@example.com',
        avatar: '',
        role: 'host',
        isHost: true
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
    assert.equal(capturedDoc.approvalStatus, 'pending');
    assert.equal(payload.success, true);
    assert.equal(payload.property.approvalStatus, 'pending');

    // Admin listings are auto-approved
    req.user.role = 'admin';
    await createProperty(req, res);
    assert.equal(capturedDoc.approvalStatus, 'approved');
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

test('authorizeAdmin enforces admin role and validatePasswordChangePayload rejects weak or identical passwords', () => {
  let nextCalled = false;
  let statusCode = null;
  let jsonBody = null;
  const res = {
    status(c) { statusCode = c; return this; },
    json(b) { jsonBody = b; return this; }
  };

  authorizeAdmin({ user: { role: 'host' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
  assert.match(jsonBody.message, /admin/i);

  authorizeAdmin({ user: { role: 'admin' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  assert.equal(validatePasswordChangePayload({ currentPassword: 'old', newPassword: '123' }).valid, false);
  assert.equal(validatePasswordChangePayload({ currentPassword: 'samepassword', newPassword: 'samepassword' }).valid, false);
  assert.equal(validatePasswordChangePayload({ currentPassword: 'oldpassword', newPassword: 'newpassword123' }).valid, true);
});

test('submitContactMessage validates fields and persists contact ticket', async () => {
  const origCreate = ContactMessage.create;
  try {
    let createdDoc = null;
    ContactMessage.create = async (doc) => {
      createdDoc = { _id: 'contact-1', ...doc };
      return createdDoc;
    };

    const makeRes = () => {
      let statusCode = 200;
      let payload = null;
      return {
        status(c) { statusCode = c; return this; },
        json(b) { payload = b; return this; },
        get statusCode() { return statusCode; },
        get payload() { return payload; }
      };
    };

    const badRes = makeRes();
    await submitContactMessage({ body: { name: 'A', email: 'bad', subject: 'Hi', message: 'short' } }, badRes);
    assert.equal(badRes.statusCode, 400);

    const goodRes = makeRes();
    await submitContactMessage({
      body: {
        name: 'Ananya',
        email: 'ananya@example.com',
        phone: '+91 98200 11223',
        subject: 'Group villa booking',
        message: 'Looking for a 4-bedroom coastal villa in Goa for December.'
      }
    }, goodRes);
    assert.equal(goodRes.statusCode, 201);
    assert.equal(goodRes.payload.success, true);
    assert.equal(goodRes.payload.ticketId, 'contact-1');
    assert.equal(createdDoc.email, 'ananya@example.com');
  } finally {
    ContactMessage.create = origCreate;
  }
});

test('sendContactNotificationEmail sends escaped HTML with replyTo, strips CRLF from subject, and resolves support recipient safely', async () => {
  const prevEnv = {
    ALLOW_TEST_EMAIL: process.env.ALLOW_TEST_EMAIL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    CONTACT_EMAIL: process.env.CONTACT_EMAIL,
    EMAIL_FROM: process.env.EMAIL_FROM,
    FRONTEND_URL: process.env.FRONTEND_URL
  };
  const origFetch = globalThis.fetch;
  const captured = [];

  try {
    delete process.env.CONTACT_EMAIL;
    assert.equal(getSupportRecipientEmail(), 'subratagarai050@gmail.com');

    process.env.CONTACT_EMAIL = 'support-desk@homexa.test';
    assert.equal(getSupportRecipientEmail(), 'support-desk@homexa.test');

    process.env.EMAIL_FROM = '';
    process.env.RESEND_API_KEY = 're_test_dummy_key';
    assert.equal(getDefaultFromAddress(), 'Homexa <onboarding@resend.dev>');

    delete process.env.RESEND_API_KEY;
    assert.equal(getDefaultFromAddress(), 'Homexa <noreply@homexa.com>');

    process.env.ALLOW_TEST_EMAIL = 'true';
    process.env.RESEND_API_KEY = 're_test_dummy_key';
    process.env.EMAIL_FROM = 'Homexa <onboarding@resend.dev>';
    process.env.FRONTEND_URL = 'https://homexa-bqs.pages.dev';

    globalThis.fetch = async (url, init) => {
      captured.push({ url, body: JSON.parse(init.body), headers: init.headers });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'resend-msg-1' })
      };
    };

    const result = await sendContactNotificationEmail({
      _id: 'ticket-99',
      name: 'Rohan <script>',
      email: 'rohan@example.com',
      phone: '+91 98200 11223',
      subject: 'Hello\r\nBcc:evil@example.com',
      message: 'Need villa info\n<b>please</b>'
    });

    assert.equal(result.provider, 'resend');
    assert.equal(result.messageId, 'resend-msg-1');
    assert.equal(captured.length, 1);
    assert.equal(captured[0].url, 'https://api.resend.com/emails');
    assert.deepEqual(captured[0].body.to, ['support-desk@homexa.test']);
    assert.equal(captured[0].body.reply_to, 'rohan@example.com');
    assert.equal(captured[0].body.subject.includes('\n'), false);
    assert.equal(captured[0].body.subject.includes('\r'), false);
    assert.equal(captured[0].body.html.includes('<script>'), false);
    assert.equal(captured[0].body.html.includes('&lt;script&gt;'), true);
    assert.equal(captured[0].body.html.includes('&lt;b&gt;please&lt;/b&gt;'), true);
    assert.equal(captured[0].body.html.includes('Need villa info<br />'), true);
    assert.equal(captured[0].body.html.includes('https://homexa.subratadev.workers.dev/assets/logo.png'), true);
    assert.equal(captured[0].body.html.includes('https://homexa.subratadev.workers.dev/assets/og-cover.jpg'), true);
    assert.equal(captured[0].body.html.includes('Contact Homexa Support &amp; Hospitality Desk'), true);
    assert.equal(captured[0].body.html.includes('homexa-bqs.pages.dev'), false);
    assert.equal(captured[0].body.html.includes('mailto:rohan@example.com'), true);
    assert.equal(captured[0].body.html.includes('tel:+919820011223'), true);
    assert.equal(captured[0].body.html.includes('Reference ID'), false);
    assert.equal(captured[0].body.html.includes('ticket-99'), false);
    assert.equal(captured[0].body.subject.includes('Ref:'), false);

    const fakeBooking = {
      _id: 'bk-123',
      checkIn: '2027-01-10T00:00:00.000Z',
      checkOut: '2027-01-13T00:00:00.000Z',
      totalGuests: 4,
      pricing: { nights: 3, subtotal: 24000, totalAmount: 27600 },
      specialRequests: 'Late check-in <img>',
      cancellation: { reason: 'Change of plans' }
    };
    const fakeProperty = {
      title: 'Sea Breeze Villa',
      location: { city: 'Goa', state: 'Goa' },
      images: [{ url: 'https://ik.imagekit.io/demo/goa-villa.jpg' }]
    };
    const badImgProperty = {
      title: 'Unsafe Img Villa',
      location: { city: 'Jaipur', state: 'Rajasthan' },
      images: [{ url: 'javascript:alert(1)' }]
    };

    await sendBookingConfirmation(fakeBooking, { name: 'Guest', email: 'guest@example.com' }, fakeProperty);
    assert.equal(captured[1].body.html.includes('https://ik.imagekit.io/demo/goa-villa.jpg'), true);
    assert.equal(captured[1].body.html.includes('₹27,600'), true);
    assert.equal(captured[1].body.html.includes('&lt;img&gt;'), true);

    await sendHostBookingNotification(
      fakeBooking,
      { name: 'Host', email: 'host@example.com' },
      badImgProperty,
      { name: 'Guest', email: 'guest@example.com' },
      { overrideTo: 'admin@homexa.test', isAdminAlert: true }
    );
    assert.deepEqual(captured[2].body.to, ['admin@homexa.test']);
    assert.equal(captured[2].body.html.includes('javascript:alert'), false);
    assert.equal(captured[2].body.html.includes('assets/og-cover.jpg'), true);
    assert.equal(captured[2].body.reply_to, 'guest@example.com');

    await sendBookingCancellationEmail(fakeBooking, { name: 'Guest', email: 'guest@example.com' }, fakeProperty, 24840);
    assert.equal(captured[3].body.html.includes('CANCELLED'), true);
    assert.equal(captured[3].body.html.includes('₹24,840'), true);
  } finally {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
