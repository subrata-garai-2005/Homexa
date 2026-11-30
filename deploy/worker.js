const BOT_USER_AGENTS = [
  'bingbot',
  'msnbot',
  'adidxbot',
  'bingpreview',
  'googlebot',
  'google-inspectiontool',
  'yandex',
  'baiduspider',
  'duckduckbot',
  'applebot',
  'facebookexternalhit',
  'twitterbot',
  'linkedinbot',
  'whatsapp',
  'slackbot',
  'discordbot',
  'redditbot',
  'pinterest',
  'chrome-lighthouse',
];

const isCrawlerRequest = (request) => {
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  return BOT_USER_AGENTS.some((bot) => ua.includes(bot));
};

const hasFileExtension = (pathname) => /\.[a-zA-Z0-9]{1,8}$/.test(pathname);

const HOP_BY_HOP_AND_CF_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'cdn-loop',
  'cf-ray',
  'cf-visitor',
  'cf-ipcountry',
  'cf-ew-via',
  'cf-worker',
  'cf-connecting-ip',
]);

const buildForwardHeaders = (request, url) => {
  const forwardHeaders = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (!HOP_BY_HOP_AND_CF_HEADERS.has(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  }
  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '';
  if (clientIp) {
    forwardHeaders.set('X-Homexa-Client-IP', clientIp);
    forwardHeaders.set('X-Forwarded-For', clientIp);
  }
  forwardHeaders.set('X-Forwarded-Host', url.host);
  forwardHeaders.set('X-Forwarded-Proto', 'https');
  return forwardHeaders;
};

const SITEMAP_TIMEOUT_MS = 4500;
const CRAWLER_PRERENDER_TIMEOUT_MS = 5000;

const normalizePathname = (pathname) => pathname.replace(/\/{2,}/g, '/') || '/';

const isSitemapRequestPath = (pathname) =>
  pathname === '/sitemap.xml' || pathname === '/sitemap.xsl';

const getEdgeCacheConfig = (request, normalizedPath) => {
  if ((request.method !== 'GET' && request.method !== 'HEAD') || request.headers.get('Authorization')) {
    return null;
  }
  if (normalizedPath === '/api/properties' || /^\/api\/properties\/[^/]+$/.test(normalizedPath)) {
    // Keep stale edge cache for 1 year so public catalog/details survive long idle periods
    return { freshTtlSec: 120, staleTtlSec: 31536000 };
  }
  if (normalizedPath === '/api/health') {
    return { freshTtlSec: 30, staleTtlSec: 86400 };
  }
  if (normalizedPath === '/sitemap.xml') {
    return { freshTtlSec: 3600, staleTtlSec: 31536000 };
  }
  if (normalizedPath === '/sitemap.xsl') {
    return { freshTtlSec: 86400, staleTtlSec: 31536000 };
  }
  return null;
};

const withCorsHeaders = (headers, requestOrigin) => {
  const out = new Headers(headers);
  out.set('Access-Control-Allow-Origin', requestOrigin);
  out.set('Access-Control-Allow-Credentials', 'true');
  out.set('Vary', 'Origin');
  out.set(
    'Access-Control-Expose-Headers',
    'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset'
  );
  return out;
};

const buildSitemapHeaders = (headers, normalizedPath) => {
  const out = new Headers(headers);
  out.delete('set-cookie');
  out.delete('vary');
  out.set(
    'Content-Type',
    normalizedPath === '/sitemap.xsl'
      ? 'text/xsl; charset=utf-8'
      : 'application/xml; charset=utf-8'
  );
  out.set('Access-Control-Allow-Origin', '*');
  if (!out.get('Cache-Control')) {
    out.set('Cache-Control', 'public, max-age=3600');
  }
  return out;
};

const fetchWithTimeout = async (targetUrl, init, timeoutMs) => {
  if (!timeoutMs || typeof AbortController === 'undefined') {
    return fetch(targetUrl, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Upstream timeout after ${timeoutMs}ms`)), timeoutMs);
  try {
    return await fetch(targetUrl, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const fetchStaticSitemapAsset = async (request, url, normalizedPath, env) => {
  if (!env?.ASSETS) return null;
  const assetUrl = new URL(normalizedPath, url.origin);
  const assetReq = new Request(assetUrl.toString(), {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: request.headers,
  });
  const assetRes = await env.ASSETS.fetch(assetReq);
  if (!assetRes || !assetRes.ok) return assetRes;
  const headers = buildSitemapHeaders(assetRes.headers, normalizedPath);
  headers.set('X-Sitemap-Source', 'static-fallback');
  return new Response(request.method === 'HEAD' ? null : assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  });
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const normalizedPath = normalizePathname(url.pathname);
    const backendBase = (env.BACKEND_URL || '').replace(/\/+$/, '');
    const isSitemapPath = isSitemapRequestPath(normalizedPath);
    const isApiOrSitemap = normalizedPath.startsWith('/api') || isSitemapPath;

    // 1. Proxy /api/* and dynamic sitemap to Backend API
    if (isApiOrSitemap) {
      const requestOrigin = request.headers.get('Origin') || url.origin;

      // CORS Preflight
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': requestOrigin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
            'Vary': 'Origin',
          },
        });
      }

      const backendUrl = `${backendBase}${normalizedPath}${url.search}`;
      const cacheCfg = getEdgeCacheConfig(request, normalizedPath);

      // Edge-cache public catalog/detail/health/sitemap GETs and maintain a stale fallback entry for upstream 429/5xx bursts
      const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      const cacheTargetUrl = new URL(url.toString());
      cacheTargetUrl.pathname = normalizedPath;
      const cacheKey = cacheCfg ? new Request(cacheTargetUrl.toString(), { method: 'GET' }) : null;
      const staleUrl = new URL(cacheTargetUrl.toString());
      staleUrl.searchParams.set('__homexa_stale', '1');
      const staleCacheKey = cacheCfg ? new Request(staleUrl.toString(), { method: 'GET' }) : null;

      if (edgeCache && cacheKey) {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const cachedHeaders = isSitemapPath
            ? buildSitemapHeaders(cached.headers, normalizedPath)
            : withCorsHeaders(cached.headers, requestOrigin);
          cachedHeaders.set('X-Edge-Cache', 'HIT');
          return new Response(request.method === 'HEAD' ? null : cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: cachedHeaders,
          });
        }
      }

      if (!backendBase) {
        if (isSitemapPath) {
          const staticRes = await fetchStaticSitemapAsset(request, url, normalizedPath, env);
          if (staticRes) return staticRes;
        }
        return new Response(
          JSON.stringify({
            success: false,
            message: 'BACKEND_URL environment variable is not configured in Cloudflare.',
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          }
        );
      }

      const init = {
        method: request.method,
        headers: buildForwardHeaders(request, url),
        redirect: 'follow',
      };

      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
        const bodyBuffer = await request.arrayBuffer();
        if (bodyBuffer && bodyBuffer.byteLength > 0) {
          init.body = bodyBuffer;
        }
      }

      const serveStaleIfAvailable = async () => {
        if (!edgeCache || !staleCacheKey) return null;
        const stale = await edgeCache.match(staleCacheKey);
        if (!stale) return null;
        const staleHeaders = isSitemapPath
          ? buildSitemapHeaders(stale.headers, normalizedPath)
          : withCorsHeaders(stale.headers, requestOrigin);
        staleHeaders.set('X-Edge-Cache', 'STALE');
        return new Response(request.method === 'HEAD' ? null : stale.body, {
          status: stale.status,
          statusText: stale.statusText,
          headers: staleHeaders,
        });
      };

      try {
        const isSafeMethod = request.method === 'GET' || request.method === 'HEAD';
        // Never stall search engine sitemap fetchers with multi-second retry loops
        const maxEdgeRetries = isSafeMethod && !isSitemapPath ? 3 : 0;
        const upstreamTimeoutMs = isSitemapPath ? SITEMAP_TIMEOUT_MS : 0;
        let response;
        let lastFetchError = null;

        for (let attempt = 0; attempt <= maxEdgeRetries; attempt++) {
          try {
            response = await fetchWithTimeout(backendUrl, init, upstreamTimeoutMs);
            lastFetchError = null;
          } catch (fetchErr) {
            lastFetchError = fetchErr;
            if (attempt === maxEdgeRetries) throw fetchErr;
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
            continue;
          }

          if (!isSafeMethod || ![429, 502, 503, 504].includes(response.status) || attempt === maxEdgeRetries) {
            break;
          }

          const retrySec = Number(response.headers.get('retry-after'));
          const backoffMs = Math.min(1500 * (attempt + 1), 4000);
          const waitMs =
            response.status === 429 && Number.isFinite(retrySec) && retrySec > 0
              ? Math.min(retrySec * 1000, 4000)
              : backoffMs;
          await new Promise((r) => setTimeout(r, waitMs));
        }
        if (lastFetchError && !response) throw lastFetchError;

        const contentType = response.headers.get('content-type') || '';

        // For sitemap/xsl, any non-200 or non-XML response should immediately fall back to stale cache or static dist asset
        if (isSitemapPath && (!response.ok || (normalizedPath === '/sitemap.xml' && !contentType.includes('xml')))) {
          const staleRes = await serveStaleIfAvailable();
          if (staleRes) return staleRes;
          const staticRes = await fetchStaticSitemapAsset(request, url, normalizedPath, env);
          if (staticRes && staticRes.ok) return staticRes;
        }

        // If upstream is throttled/restarting on a cached GET route, serve the last known-good edge cache copy
        if ([429, 502, 503, 504].includes(response.status)) {
          const staleRes = await serveStaleIfAvailable();
          if (staleRes) return staleRes;
        }

        if ([429, 502, 503, 504].includes(response.status) && !contentType.includes('application/json') && normalizedPath.startsWith('/api')) {
          const retryAfter = response.headers.get('retry-after');
          const message =
            response.status === 429
              ? 'Server is busy waking up. Please try again in a few seconds.'
              : 'Backend server is waking up or temporarily unavailable. Please try again in a moment.';
          const errHeaders = {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': requestOrigin,
            'Access-Control-Allow-Credentials': 'true',
            'Vary': 'Origin',
            'Access-Control-Expose-Headers': 'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset',
          };
          if (response.status === 429) {
            errHeaders['Retry-After'] = retryAfter || '5';
          }
          return new Response(
            JSON.stringify({
              success: false,
              code: response.status === 429 ? 'RATE_LIMITED' : 'BACKEND_UNAVAILABLE',
              message,
            }),
            {
              status: response.status,
              headers: errHeaders,
            }
          );
        }
        const resHeaders = isSitemapPath
          ? buildSitemapHeaders(response.headers, normalizedPath)
          : withCorsHeaders(response.headers, requestOrigin);
        const finalResponse = new Response(request.method === 'HEAD' ? null : response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: resHeaders,
        });

        if (edgeCache && cacheKey && cacheCfg && request.method === 'GET' && response.status === 200) {
          const toCache = finalResponse.clone();
          const bodyBytes = await toCache.arrayBuffer();
          const baseCacheHeaders = new Headers(toCache.headers);
          baseCacheHeaders.delete('set-cookie');
          baseCacheHeaders.delete('vary');

          const freshHeaders = new Headers(baseCacheHeaders);
          freshHeaders.set('Cache-Control', `public, max-age=${cacheCfg.freshTtlSec}`);

          const staleHeaders = new Headers(baseCacheHeaders);
          staleHeaders.set('Cache-Control', `public, max-age=${cacheCfg.staleTtlSec}`);

          await Promise.all([
            edgeCache.put(cacheKey, new Response(bodyBytes, { status: 200, headers: freshHeaders })).catch(() => {}),
            edgeCache.put(staleCacheKey, new Response(bodyBytes, { status: 200, headers: staleHeaders })).catch(() => {}),
          ]);
        }

        return finalResponse;
      } catch (err) {
        const staleRes = await serveStaleIfAvailable();
        if (staleRes) return staleRes;
        // Fallback to static asset if backend is unreachable or timed out for sitemap
        if (isSitemapPath) {
          const staticRes = await fetchStaticSitemapAsset(request, url, normalizedPath, env);
          if (staticRes && staticRes.ok) return staticRes;
        }
        return new Response(
          JSON.stringify({
            success: false,
            message: `Backend connection failed: ${err.message || 'Server unreachable'}. Check that your backend (${backendBase}) is active.`,
            error: err.message,
            target: backendUrl,
          }),
          {
            status: 502,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
              'X-Proxy-Error': String(err.message || '502 Bad Gateway'),
            },
          }
        );
      }
    }

    // 2. For search engine / social crawlers requesting HTML pages, proxy to backend SEO prerenderer
    // so Bingbot/Googlebot receive route-specific meta tags, canonical URLs, JSON-LD, and 404 statuses.
    if (
      backendBase &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !hasFileExtension(normalizedPath) &&
      isCrawlerRequest(request)
    ) {
      try {
        const backendUrl = `${backendBase}${normalizedPath}${url.search}`;
        const response = await fetchWithTimeout(
          backendUrl,
          {
            method: request.method,
            headers: buildForwardHeaders(request, url),
            redirect: 'follow',
          },
          CRAWLER_PRERENDER_TIMEOUT_MS
        );
        const contentType = response.headers.get('content-type') || '';
        if (response.status < 500 && contentType.includes('text/html')) {
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        }
      } catch {
        // Fall through to static SPA assets if backend prerender is unreachable
      }
    }

    // 3. Serve static frontend files (React SPA)
    return env.ASSETS.fetch(request);
  },
};
