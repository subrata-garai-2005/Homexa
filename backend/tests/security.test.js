import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';

import app from '../server.js';
import Property from '../src/models/Property.js';
import User from '../src/models/User.js';
import { getPropertyById } from '../src/controllers/propertyController.js';
import { updateProfile } from '../src/controllers/authController.js';
import { listUsers } from '../src/controllers/adminController.js';
import { getClientIp } from '../src/middleware/rateLimiter.js';
import { detectImageType, validateUploadedImages } from '../src/middleware/upload.js';
import { getImageKit, uploadToImageKit } from '../src/config/imagekit.js';
import { sanitizePropertyImagesInput, validateImageUrl } from '../src/validators/mediaValidator.js';
import { validateAvatarUrl } from '../src/validators/authValidator.js';
import worker from '../../deploy/worker.js';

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
    const bodyChunks = [];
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

test('Express blocks raw and URL-encoded sensitive files (.env, .git, .sql, .bak, _worker.js)', async () => {
  const blockedPaths = [
    '/.env',
    '/%2eenv',
    '/backend/.env',
    '/.git/config',
    '/%2egit/config',
    '/backup.sql',
    '/db.bak',
    '/_worker.js'
  ];

  for (const path of blockedPaths) {
    const res = await invokeExpress(app, { url: path });
    assert.equal(res.status, 403, `Expected 403 for ${path}, got ${res.status}`);
  }

  const malformed = await invokeExpress(app, { url: '/%E0%A4%A' });
  assert.equal(malformed.status, 400);
});

test('Express CORS allowlist permits configured FRONTEND_URL and omits untrusted origins', async () => {
  const prevFrontendUrl = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://homexa-bqs.pages.dev';
  try {
    const allowedRes = await invokeExpress(app, {
      url: '/api',
      headers: { origin: 'https://homexa-bqs.pages.dev' }
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers['access-control-allow-origin'], 'https://homexa-bqs.pages.dev');
    assert.equal(allowedRes.headers['access-control-allow-credentials'], 'true');
    assert.equal(allowedRes.json.endpoints, undefined);

    const evilRes = await invokeExpress(app, {
      url: '/api',
      headers: { origin: 'https://evil.example' }
    });
    assert.equal(evilRes.headers['access-control-allow-origin'], undefined);
  } finally {
    if (prevFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prevFrontendUrl;
  }
});

test('getPropertyById does not request or expose host email address', async () => {
  const origDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  const origFindById = Property.findById;
  const populateCalls = [];

  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
  Property.findById = () => ({
    populate(field, select) {
      populateCalls.push({ field, select });
      return this;
    },
    then(resolve) {
      resolve({ _id: 'prop-1', title: 'Beach Villa', host: { _id: 'h1', name: 'Host' } });
    }
  });

  try {
    let payload = null;
    const res = {
      set() {},
      status() { return this; },
      json(data) { payload = data; return this; }
    };
    await getPropertyById({ params: { id: 'prop-1' }, headers: {} }, res);
    assert.equal(payload.success, true);
    const hostPop = populateCalls.find((c) => c.field === 'host');
    assert.ok(hostPop);
    assert.equal(/\bemail\b/.test(hostPop.select), false);
  } finally {
    Property.findById = origFindById;
    if (origDescriptor) Object.defineProperty(mongoose.connection, 'readyState', origDescriptor);
    else delete mongoose.connection.readyState;
  }
});

test('Cloudflare Worker hides BACKEND_URL on 502 errors, enforces CORS allowlist, and blocks sensitive static paths', async () => {
  const origFetch = global.fetch;
  try {
    global.fetch = async () => {
      throw new Error('connect ECONNREFUSED 10.0.0.5:5000');
    };

    const failRes = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', {
        method: 'GET',
        headers: { Origin: 'https://homexa-bqs.pages.dev' }
      }),
      { BACKEND_URL: 'https://secret-origin.onrender.com' }
    );
    assert.equal(failRes.status, 502);
    const failText = await failRes.text();
    assert.equal(failText.includes('secret-origin.onrender.com'), false);
    assert.equal(failText.includes('10.0.0.5'), false);
    assert.equal(failRes.headers.get('X-Proxy-Error'), null);
    assert.equal(failRes.headers.get('Access-Control-Allow-Origin'), 'https://homexa-bqs.pages.dev');

    const evilPreflight = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' }
      }),
      { BACKEND_URL: 'https://secret-origin.onrender.com' }
    );
    assert.equal(evilPreflight.status, 403);
    assert.equal(evilPreflight.headers.get('Access-Control-Allow-Origin'), null);

    const sensitiveAsset = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/%2eenv', { method: 'GET' }),
      {
        BACKEND_URL: 'https://secret-origin.onrender.com',
        ASSETS: { fetch: async () => new Response('should not reach assets', { status: 200 }) }
      }
    );
    assert.equal(sensitiveAsset.status, 403);
  } finally {
    global.fetch = origFetch;
  }
});

test('getClientIp requires matching PROXY_SECRET when configured before trusting X-Homexa-Client-IP', () => {
  const prevSecret = process.env.PROXY_SECRET;
  process.env.PROXY_SECRET = 'shared-worker-secret-123';
  try {
    const spoofed = getClientIp({
      headers: { 'x-homexa-client-ip': '127.0.0.1' },
      ip: '198.51.100.99'
    });
    assert.equal(spoofed, '198.51.100.99');

    const trusted = getClientIp({
      headers: {
        'x-homexa-client-ip': '203.0.113.10',
        'x-homexa-proxy-secret': 'shared-worker-secret-123'
      },
      ip: '198.51.100.99'
    });
    assert.equal(trusted, '203.0.113.10');
  } finally {
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
  }
});

test('updateProfile rejects unsafe javascript: avatar URLs and listUsers escapes regex metacharacters', async () => {
  const origUserFindById = User.findById;
  const origUserFind = User.find;
  let capturedFilter = null;

  User.findById = () => ({
    select: async () => ({ _id: 'u1', name: 'Alice', save: async () => {} })
  });
  User.find = (filter) => {
    capturedFilter = filter;
    return {
      select() { return this; },
      sort() { return this; },
      limit() { return this; },
      lean: async () => []
    };
  };

  try {
    let statusCode = 200;
    let body = null;
    await updateProfile(
      { user: { _id: 'u1' }, body: { avatar: 'javascript:alert(1)' } },
      { status(c) { statusCode = c; return this; }, json(b) { body = b; return this; } }
    );
    assert.equal(statusCode, 400);
    assert.equal(body.success, false);

    let adminBody = null;
    await listUsers(
      { query: { q: 'a.*+?^$' } },
      { status() { return this; }, json(b) { adminBody = b; return this; } }
    );
    assert.equal(adminBody.success, true);
    assert.equal(capturedFilter.$or[0].name.$regex, 'a\\.\\*\\+\\?\\^\\$');
  } finally {
    User.findById = origUserFindById;
    User.find = origUserFind;
  }
});

test('detectImageType and validateUploadedImages verify magic bytes and block SVG/spoofed uploads', () => {
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const gifBuf = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00', 'binary');
  const webpBuf = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from('VP8 ')]);
  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');

  assert.deepEqual(detectImageType(jpegBuf), { mime: 'image/jpeg', ext: '.jpg' });
  assert.deepEqual(detectImageType(pngBuf), { mime: 'image/png', ext: '.png' });
  assert.deepEqual(detectImageType(gifBuf), { mime: 'image/gif', ext: '.gif' });
  assert.deepEqual(detectImageType(webpBuf), { mime: 'image/webp', ext: '.webp' });
  assert.equal(detectImageType(svgBuf), null);

  let err1 = null;
  validateUploadedImages(
    { files: [{ buffer: svgBuf, mimetype: 'image/png', originalname: 'exploit.png' }] },
    {},
    (err) => { err1 = err; }
  );
  assert.ok(err1);
  assert.equal(err1.statusCode, 400);

  let err2 = null;
  validateUploadedImages(
    { files: [{ buffer: jpegBuf, mimetype: 'image/png', originalname: 'fake.png' }] },
    {},
    (err) => { err2 = err; }
  );
  assert.ok(err2);
  assert.equal(err2.statusCode, 400);

  let err3 = null;
  const goodFile = { buffer: webpBuf, mimetype: 'image/webp', originalname: 'villa.webp' };
  validateUploadedImages({ files: [goodFile] }, {}, (err) => { err3 = err; });
  assert.equal(err3, undefined);
  assert.equal(goodFile.verifiedMime, 'image/webp');
  assert.equal(goodFile.verifiedExt, '.webp');
});

test('getImageKit fails loudly in production without IMAGEKIT_* env vars (no Unsplash fallback)', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevPub = process.env.IMAGEKIT_PUBLIC_KEY;
  const prevPriv = process.env.IMAGEKIT_PRIVATE_KEY;
  const prevUrl = process.env.IMAGEKIT_URL_ENDPOINT;

  process.env.NODE_ENV = 'production';
  delete process.env.IMAGEKIT_PUBLIC_KEY;
  delete process.env.IMAGEKIT_PRIVATE_KEY;
  delete process.env.IMAGEKIT_URL_ENDPOINT;

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

  try {
    assert.throws(() => getImageKit(), /Missing ImageKit configuration/i);
    await assert.rejects(() => uploadToImageKit({ buffer: pngBuf }, 'test', '/homexa/properties'), /Missing ImageKit configuration/i);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevPub !== undefined) process.env.IMAGEKIT_PUBLIC_KEY = prevPub;
    if (prevPriv !== undefined) process.env.IMAGEKIT_PRIVATE_KEY = prevPriv;
    if (prevUrl !== undefined) process.env.IMAGEKIT_URL_ENDPOINT = prevUrl;
  }
});

test('sanitizePropertyImagesInput and validateAvatarUrl block unsafe schemes, Base64, http://, //, and >10 images', () => {
  const ok = sanitizePropertyImagesInput([
    { url: 'https://ik.imagekit.io/demo/villa.webp', evilExtra: 'dropped', fileId: 'spoofed' },
    { url: '/assets/stays/goa-infinity-villa.webp' }
  ]);
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.images, [
    { url: 'https://ik.imagekit.io/demo/villa.webp' },
    { url: '/assets/stays/goa-infinity-villa.webp' }
  ]);

  const badInputs = [
    [{ url: 'javascript:alert(1)' }],
    [{ url: 'data:image/svg+xml,<svg/>' }],
    [{ url: 'http://example.com/a.jpg' }],
    [{ url: '//evil.com/a.jpg' }],
    [{ url: '/assets/../secret.png' }],
    ['https://ik.imagekit.io/demo/string-not-object.webp'],
    Array.from({ length: 11 }, (_, i) => ({ url: `https://ik.imagekit.io/demo/${i}.webp` }))
  ];
  for (const input of badInputs) {
    assert.equal(sanitizePropertyImagesInput(input).valid, false, `Expected reject for ${JSON.stringify(input)}`);
  }

  assert.equal(validateImageUrl('https://ik.imagekit.io/demo/pic.svg').valid, false);
  assert.equal(validateAvatarUrl('data:image/png;base64,iVBORw0KGgo=').valid, false);
  assert.equal(validateAvatarUrl('http://example.com/avatar.jpg').valid, false);
  assert.equal(validateAvatarUrl('//evil.com/avatar.jpg').valid, false);
  assert.equal(validateAvatarUrl('https://ik.imagekit.io/demo/avatar.webp').valid, true);
});

test('Express & Worker emit restrictive CSP without data: SVG and avoid immutable cache on unhashed /assets/*', async () => {
  const apiRes = await invokeExpress(app, { url: '/api' });
  const csp = apiRes.headers['content-security-policy'];
  assert.ok(csp, 'Expected CSP header on Express response');
  assert.match(csp, /img-src 'self' https:\/\/ik\.imagekit\.io/);
  assert.match(csp, /script-src 'self' https:\/\/checkout\.razorpay\.com https:\/\/cdn\.razorpay\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.razorpay\.com/);
  assert.match(csp, /frame-src [^;]*https:\/\/\*\.razorpay\.com/);
  assert.equal(/data:/i.test(csp), false);
  assert.equal(/unsplash/i.test(csp), false);
  assert.equal(apiRes.headers['cross-origin-opener-policy'], 'same-origin-allow-popups');
  assert.equal(apiRes.headers['cross-origin-resource-policy'], 'same-origin');

  const env = {
    IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/nbdqh0wmzu',
    ASSETS: {
      fetch: async () => new Response('ok', { status: 200, headers: { 'Content-Type': 'image/webp' } })
    }
  };

  const unhashed = await worker.fetch(new Request('https://homexa-bqs.pages.dev/assets/stays/goa-infinity-villa.webp'), env);
  assert.equal(unhashed.headers.get('Cache-Control'), 'public, max-age=86400, must-revalidate');
  assert.match(unhashed.headers.get('Content-Security-Policy'), /img-src 'self' https:\/\/ik\.imagekit\.io/);
  assert.match(unhashed.headers.get('Content-Security-Policy'), /script-src 'self' https:\/\/checkout\.razorpay\.com https:\/\/cdn\.razorpay\.com/);
  assert.match(unhashed.headers.get('Content-Security-Policy'), /connect-src [^;]*https:\/\/\*\.razorpay\.com/);
  assert.match(unhashed.headers.get('Content-Security-Policy'), /frame-src [^;]*https:\/\/\*\.razorpay\.com/);
  assert.equal(/data:/i.test(unhashed.headers.get('Content-Security-Policy')), false);

  const hashed = await worker.fetch(new Request('https://homexa-bqs.pages.dev/assets/index-AbCdEf12.js'), env);
  assert.equal(hashed.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
});
