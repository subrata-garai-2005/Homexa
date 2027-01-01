import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';

import app from '../server.js';
import Property from '../src/models/Property.js';
import { buildPropertyJsonLd, injectSeoIntoHtml, resolveRouteSeo } from '../src/utils/seo.js';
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
      resolve({ status: res.statusCode, headers: resHeaders, text: raw });
    };

    expressApp.handle(req, res, () => {
      res.statusCode = 404;
      res.end(JSON.stringify({ success: false, message: 'Not Found' }));
    });
  });
};

test('Express /robots.txt and /sitemap.xml emit valid SEO directives and live property URLs', async () => {
  const origDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  const origFind = Property.find;

  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
  Property.find = () => ({
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => [
      {
        _id: '507f1f77bcf86cd799439011',
        images: [{ url: 'https://ik.imagekit.io/demo/goa-villa.webp' }],
        updatedAt: '2026-12-01T00:00:00.000Z'
      }
    ]
  });

  const prevFrontend = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://homexa-bqs.pages.dev';

  try {
    const robotsRes = await invokeExpress(app, { url: '/robots.txt' });
    assert.equal(robotsRes.status, 200);
    assert.match(robotsRes.headers['content-type'], /text\/plain/);
    assert.match(robotsRes.text, /Allow: \/api\/properties/);
    assert.match(robotsRes.text, /Allow: \/api\/seo\//);
    assert.match(robotsRes.text, /Allow: \/assets\//);
    assert.match(robotsRes.text, /Allow: \/fonts\//);
    assert.match(robotsRes.text, /Disallow: \/api\//);
    assert.match(robotsRes.text, /Disallow: \/settings/);
    assert.match(robotsRes.text, /User-agent: PerplexityBot[\s\S]*Disallow: \/admin/);
    assert.match(robotsRes.text, /User-agent: Claude-SearchBot[\s\S]*Disallow: \/login/);
    assert.match(robotsRes.text, /Sitemap: https:\/\/homexa-bqs\.pages\.dev\/sitemap\.xml/);

    const sitemapRes = await invokeExpress(app, { url: '/sitemap.xml' });
    assert.equal(sitemapRes.status, 200);
    assert.match(sitemapRes.headers['content-type'], /application\/xml/);
    assert.match(sitemapRes.text, /<loc>https:\/\/homexa-bqs\.pages\.dev\/<\/loc>/);
    assert.match(sitemapRes.text, /<loc>https:\/\/homexa-bqs\.pages\.dev\/properties\?city=Goa<\/loc>/);
    assert.match(sitemapRes.text, /<loc>https:\/\/homexa-bqs\.pages\.dev\/properties\/507f1f77bcf86cd799439011<\/loc>/);
    assert.match(sitemapRes.text, /<image:loc>https:\/\/ik\.imagekit\.io\/demo\/goa-villa\.webp<\/image:loc>/);

    // X-Forwarded-Host from trusted Worker overrides stale FRONTEND_URL when host is allowlisted
    process.env.FRONTEND_URL = 'https://homexa.pages.dev';
    const prevProxySecret = process.env.PROXY_SECRET;
    process.env.PROXY_SECRET = 'test-seo-worker-secret';
    try {
      const forwardedSitemapRes = await invokeExpress(app, {
        url: '/sitemap.xml',
        headers: {
          'x-forwarded-host': 'homexa.subratadev.workers.dev',
          'x-forwarded-proto': 'https',
          'x-homexa-proxy-secret': 'test-seo-worker-secret'
        }
      });
      assert.equal(forwardedSitemapRes.status, 200);
      assert.match(forwardedSitemapRes.text, /<loc>https:\/\/homexa\.subratadev\.workers\.dev\/<\/loc>/);
      assert.equal(forwardedSitemapRes.text.includes('https://homexa.pages.dev/'), false);
    } finally {
      if (prevProxySecret === undefined) delete process.env.PROXY_SECRET;
      else process.env.PROXY_SECRET = prevProxySecret;
    }
  } finally {
    Property.find = origFind;
    if (origDescriptor) Object.defineProperty(mongoose.connection, 'readyState', origDescriptor);
    else delete mongoose.connection.readyState;
    if (prevFrontend === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prevFrontend;
  }
});

test('Express 301 redirects legacy alias routes and sets X-Robots-Tag on /api/*', async () => {
  const redirectRes = await invokeExpress(app, { url: '/privacy' });
  assert.equal(redirectRes.status, 301);
  assert.equal(redirectRes.headers.location, '/privacy-policy');

  const apiRes = await invokeExpress(app, { url: '/api' });
  assert.equal(apiRes.status, 200);
  assert.equal(apiRes.headers['x-robots-tag'], 'noindex, nofollow');
});

test('buildPropertyJsonLd omits AggregateRating when reviewCount is 0 and includes it when count > 0', () => {
  const unreviewed = buildPropertyJsonLd(
    {
      _id: '507f1f77bcf86cd799439012',
      title: 'Sea Breeze Villa',
      description: 'Coastal retreat',
      price: 4500,
      location: { city: 'Goa', state: 'Goa', country: 'India' },
      rating: { average: 4.8, count: 0 }
    },
    'https://homexa-bqs.pages.dev'
  );
  assert.equal(unreviewed['@graph'][0].aggregateRating, undefined);

  const reviewed = buildPropertyJsonLd(
    {
      _id: '507f1f77bcf86cd799439012',
      title: 'Sea Breeze Villa',
      description: 'Coastal retreat',
      price: 4500,
      location: { city: 'Goa', state: 'Goa', country: 'India' },
      rating: { average: 4.9, count: 14 }
    },
    'https://homexa-bqs.pages.dev'
  );
  assert.equal(reviewed['@graph'][0].aggregateRating.reviewCount, 14);
  assert.equal(reviewed['@graph'][0].aggregateRating.ratingValue, 4.9);
});

test('injectSeoIntoHtml injects canonical, OG, Twitter, GSC verification, and JSON-LD without duplicating tags', () => {
  const baseHtml = '<!doctype html><html><head><title>Old</title><meta name="description" content="old" /><meta name="google-site-verification" content="existing-gsc" /><meta name="msvalidate.01" content="0F2BD15B53933610F1111308921DE4EE" /></head><body><div id="root"></div></body></html>';
  const seo = resolveRouteSeo('/', new URLSearchParams(), 'https://homexa-bqs.pages.dev');
  assert.equal(seo.title, 'Homexa - Vacation Rentals and Verified Stays in India');
  assert.equal(seo.jsonLd['@graph'][0].contactPoint.contactType, 'customer service');
  const html = injectSeoIntoHtml(baseHtml, seo, 'gsc-token-123');
  assert.match(html, /<link rel="canonical" href="https:\/\/homexa-bqs\.pages\.dev\/" \/>/);
  assert.match(html, /<meta property="og:title"/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/);
  assert.match(html, /<meta name="google-site-verification" content="gsc-token-123" \/>/);
  assert.equal((html.match(/name="google-site-verification"/g) || []).length, 1);
  assert.match(html, /<meta name="msvalidate\.01" content="0F2BD15B53933610F1111308921DE4EE" \/>/);
  assert.match(html, /<script id="homexa-jsonld" type="application\/ld\+json">/);
  assert.equal((html.match(/<meta name="description"/g) || []).length, 1);

  const preservedHtml = injectSeoIntoHtml(baseHtml, seo, '');
  assert.match(preservedHtml, /<meta name="google-site-verification" content="existing-gsc" \/>/);
  assert.match(preservedHtml, /<meta name="msvalidate\.01" content="0F2BD15B53933610F1111308921DE4EE" \/>/);
  assert.match(preservedHtml, /<body><div id="root"><\/div><\/body>/);
});

test('Cloudflare Worker handles trailing slash 301, legacy 301, robots.txt, sitemap.xml, dynamic property HTML, and 404 status', async () => {
  const origFetch = global.fetch;
  const sampleHtml = '<!doctype html><html><head><title>Homexa</title></head><body><div id="root"></div></body></html>';
  const propId = '507f1f77bcf86cd799439011';

  const mockAssets = {
    fetch: async (req) => {
      const u = new URL(req.url);
      if (u.pathname === '/index.html' || u.pathname === '/' || u.pathname === '/about' || u.pathname.startsWith('/properties/')) {
        return new Response(sampleHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (u.pathname === '/assets/app.js' || u.pathname === '/assets/app-AbCdEf12.js') {
        return new Response('console.log(1)', { status: 200, headers: { 'Content-Type': 'application/javascript' } });
      }
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
  };

  try {
    // 1. Trailing slash 301
    const slashRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/about/'), { ASSETS: mockAssets });
    assert.equal(slashRes.status, 301);
    assert.equal(slashRes.headers.get('location'), 'https://homexa-bqs.pages.dev/about');

    // 2. Legacy route 301
    const legacyRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/privacy'), { ASSETS: mockAssets });
    assert.equal(legacyRes.status, 301);
    assert.equal(legacyRes.headers.get('location'), 'https://homexa-bqs.pages.dev/privacy-policy');

    // 3. robots.txt
    const robotsRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/robots.txt'), { ASSETS: mockAssets });
    assert.equal(robotsRes.status, 200);
    const robotsText = await robotsRes.text();
    assert.match(robotsText, /Allow: \/api\/properties/);
    assert.match(robotsText, /Disallow: \/api\//);
    assert.match(robotsText, /Sitemap: https:\/\/homexa-bqs\.pages\.dev\/sitemap\.xml/);

    // 4. Property detail HTML injection via /api/seo/property/:id
    global.fetch = async (targetUrl) => {
      if (String(targetUrl).includes(`/api/seo/property/${propId}`)) {
        return new Response(
          JSON.stringify({
            success: true,
            property: {
              _id: propId,
              title: 'Coconut Palm Villa',
              description: 'Private pool villa near Candolim Beach.',
              price: 6500,
              priceUnit: 'night',
              location: { city: 'Goa', state: 'Goa', country: 'India' },
              images: [{ url: 'https://ik.imagekit.io/demo/palm.webp' }],
              rating: { average: 4.9, count: 12 }
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    };

    const propRes = await worker.fetch(new Request(`https://homexa-bqs.pages.dev/properties/${propId}`), {
      BACKEND_URL: 'https://homexa-backend.onrender.com',
      ASSETS: mockAssets,
      GOOGLE_SITE_VERIFICATION: 'verify-xyz'
    });
    assert.equal(propRes.status, 200);
    const propHtml = await propRes.text();
    assert.match(propHtml, /<title>Coconut Palm Villa in Goa \| Homexa<\/title>/);
    assert.match(propHtml, /<link rel="canonical" href="https:\/\/homexa-bqs\.pages\.dev\/properties\/507f1f77bcf86cd799439011" \/>/);
    assert.match(propHtml, /<meta name="google-site-verification" content="verify-xyz" \/>/);
    assert.match(propHtml, /"@type":"LodgingBusiness"/);

    // 5. Unknown route returns true HTTP 404 + X-Robots-Tag: noindex, nofollow
    const notFoundRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/non-existent-route'), {
      ASSETS: mockAssets
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // 6. Avoid 1-year immutable cache on unhashed /assets/*; allow immutable only on hashed Vite bundles
    const unhashedAssetRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/assets/app.js'), {
      ASSETS: mockAssets
    });
    assert.equal(unhashedAssetRes.status, 200);
    assert.equal(unhashedAssetRes.headers.get('cache-control'), 'public, max-age=86400, must-revalidate');

    const hashedAssetRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/assets/app-AbCdEf12.js'), {
      ASSETS: mockAssets
    });
    assert.equal(hashedAssetRes.status, 200);
    assert.equal(hashedAssetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

    // 7. Worker /sitemap.xml rewrites mismatched backend host to request origin and falls back on backend error
    global.fetch = async (targetUrl) => {
      if (String(targetUrl).endsWith('/sitemap.xml')) {
        return new Response(
          '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://homexa.pages.dev/</loc></url></urlset>',
          { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
        );
      }
      return new Response('Not found', { status: 404 });
    };
    const sitemapRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/sitemap.xml'), {
      BACKEND_URL: 'https://homexa-backend.onrender.com',
      ASSETS: mockAssets
    });
    assert.equal(sitemapRes.status, 200);
    const sitemapText = await sitemapRes.text();
    assert.match(sitemapText, /<loc>https:\/\/homexa-bqs\.pages\.dev\/<\/loc>/);
    assert.equal(sitemapText.includes('https://homexa.pages.dev/'), false);

    global.fetch = async () => {
      throw new Error('Backend timeout');
    };
    const fallbackSitemapRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/sitemap.xml'), {
      BACKEND_URL: 'https://homexa-backend.onrender.com',
      ASSETS: mockAssets
    });
    assert.equal(fallbackSitemapRes.status, 200);
    const fallbackXml = await fallbackSitemapRes.text();
    assert.match(fallbackXml, /<loc>https:\/\/homexa-bqs\.pages\.dev\/<\/loc>/);
    assert.match(fallbackXml, /<loc>https:\/\/homexa-bqs\.pages\.dev\/properties\?city=Goa<\/loc>/);
  } finally {
    global.fetch = origFetch;
  }
});

test('Cloudflare Worker returns 404 for missing .xml paths (soft-200 prevention) and avoids Goa, Goa duplication', async () => {
  const sampleHtml = '<!doctype html><html><head><title>Homexa</title></head><body><div id="root"></div></body></html>';
  const mockAssets = {
    fetch: async (req) => {
      const u = new URL(req.url);
      if (u.pathname === '/assets/app.js' || u.pathname === '/assets/app-AbCdEf12.js') {
        return new Response('console.log(1)', { status: 200, headers: { 'Content-Type': 'application/javascript' } });
      }
      // Simulate Cloudflare Pages _redirects SPA fallback returning index.html with status 200
      return new Response(sampleHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
  };

  const missingSitemapRes = await worker.fetch(new Request('https://homexa-bqs.pages.dev/sitemap_index.xml'), {
    ASSETS: mockAssets,
  });
  assert.equal(missingSitemapRes.status, 404);
  assert.equal(missingSitemapRes.headers.get('x-robots-tag'), 'noindex, nofollow');

  const seo = resolveRouteSeo('/properties/507f1f77bcf86cd799439012', new URLSearchParams(), 'https://homexa-bqs.pages.dev', {
    _id: '507f1f77bcf86cd799439012',
    title: 'Goa Beach House',
    description: 'Bright coastal home near Baga.',
    price: 5000,
    location: { city: 'Goa', state: 'Goa', country: 'India' },
  });
  assert.equal(seo.description.includes('Goa, Goa'), false);
  assert.match(seo.description, /Goa\./);
});

test('Cloudflare Worker isolate memory cache serves HIT for /api/properties and /sitemap.xml when caches.default is a no-op', async () => {
  const origFetch = global.fetch;
  const origCaches = global.caches;
  let fetchCount = 0;

  // Simulate Cloudflare *.pages.dev where caches.default.put succeeds silently but match returns undefined
  global.caches = {
    default: {
      match: async () => undefined,
      put: async () => {},
    },
  };

  try {
    global.fetch = async (targetUrl) => {
      fetchCount++;
      if (String(targetUrl).endsWith('/sitemap.xml')) {
        return new Response(
          '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://homexa-cache-test.pages.dev/</loc></url></urlset>',
          { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
        );
      }
      return new Response(
        JSON.stringify({ success: true, properties: [{ _id: 'p-cache-1' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const env = { BACKEND_URL: 'https://homexa-backend.onrender.com' };
    const apiReq = new Request('https://homexa-cache-test.pages.dev/api/properties?limit=8', { method: 'GET' });
    const res1 = await worker.fetch(apiReq, env);
    assert.equal(res1.status, 200);
    assert.equal(fetchCount, 1);

    const res2 = await worker.fetch(apiReq, env);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(fetchCount, 1);

    const smReq = new Request('https://homexa-cache-test.pages.dev/sitemap.xml', { method: 'GET' });
    const sm1 = await worker.fetch(smReq, env);
    assert.equal(sm1.status, 200);
    assert.equal(sm1.headers.get('X-Edge-Cache'), 'MISS');
    assert.equal(fetchCount, 2);

    const sm2 = await worker.fetch(smReq, env);
    assert.equal(sm2.status, 200);
    assert.equal(sm2.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(fetchCount, 2);
  } finally {
    global.fetch = origFetch;
    if (origCaches === undefined) delete global.caches;
    else global.caches = origCaches;
  }
});
