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

const buildForwardHeaders = (request, url, env) => {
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
  if (env?.PROXY_SECRET) {
    forwardHeaders.set('X-Homexa-Proxy-Secret', env.PROXY_SECRET);
  }
  forwardHeaders.set('X-Forwarded-Host', url.host);
  forwardHeaders.set('X-Forwarded-Proto', 'https');
  return forwardHeaders;
};

const normalizePathname = (pathname) => pathname.replace(/\/{2,}/g, '/') || '/';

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
  return null;
};

const parseAllowedOrigins = (env, url) => {
  const allowed = new Set([url.origin]);
  const rawList = [env?.FRONTEND_URL, env?.ALLOWED_ORIGINS]
    .filter(Boolean)
    .join(',');
  for (const item of rawList.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }
  return allowed;
};

const resolveAllowedOrigin = (request, url, env) => {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = parseAllowedOrigins(env, url);
  if (allowed.has(normalized)) return origin;
  return null;
};

const withCorsHeaders = (headers, allowedOrigin) => {
  const out = new Headers(headers);
  if (allowedOrigin) {
    out.set('Access-Control-Allow-Origin', allowedOrigin);
    out.set('Access-Control-Allow-Credentials', 'true');
    out.set('Vary', 'Origin');
  }
  out.set(
    'Access-Control-Expose-Headers',
    'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset'
  );
  return out;
};

const isSensitiveStaticPath = (pathname) => {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const normalized = decoded.replace(/\/{2,}/g, '/');
  if (/(^|\/)\./.test(normalized)) return true;
  if (/^\/(_worker\.js|_headers|_redirects)$/i.test(normalized)) return true;
  if (/\.(env|sql|bak|dump|old|orig|log|pem|key|crt|p12|swp)$/i.test(normalized)) return true;
  return false;
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const normalizedPath = normalizePathname(url.pathname);
    const backendBase = (env.BACKEND_URL || '').replace(/\/+$/, '');

    // 1. Proxy /api/* to Backend API
    if (normalizedPath.startsWith('/api')) {
      const requestOrigin = request.headers.get('Origin');
      const allowedOrigin = resolveAllowedOrigin(request, url, env);

      // CORS Preflight
      if (request.method === 'OPTIONS') {
        if (requestOrigin && !allowedOrigin) {
          return new Response(JSON.stringify({ success: false, message: 'Origin not allowed' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json', 'Vary': 'Origin' },
          });
        }
        const preflightHeaders = {
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
          'Vary': 'Origin',
        };
        if (allowedOrigin) {
          preflightHeaders['Access-Control-Allow-Origin'] = allowedOrigin;
          preflightHeaders['Access-Control-Allow-Credentials'] = 'true';
        }
        return new Response(null, {
          status: 204,
          headers: preflightHeaders,
        });
      }

      const backendUrl = `${backendBase}${normalizedPath}${url.search}`;
      const cacheCfg = getEdgeCacheConfig(request, normalizedPath);

      // Edge-cache public catalog/detail/health GETs and maintain a stale fallback entry for upstream 429/5xx bursts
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
          const cachedHeaders = withCorsHeaders(cached.headers, allowedOrigin);
          cachedHeaders.set('X-Edge-Cache', 'HIT');
          return new Response(request.method === 'HEAD' ? null : cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: cachedHeaders,
          });
        }
      }

      if (!backendBase) {
        return new Response(
          JSON.stringify({
            success: false,
            message: 'Backend service is not configured.',
          }),
          {
            status: 503,
            headers: withCorsHeaders({ 'Content-Type': 'application/json' }, allowedOrigin),
          }
        );
      }

      const init = {
        method: request.method,
        headers: buildForwardHeaders(request, url, env),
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
        const staleHeaders = withCorsHeaders(stale.headers, allowedOrigin);
        staleHeaders.set('X-Edge-Cache', 'STALE');
        return new Response(request.method === 'HEAD' ? null : stale.body, {
          status: stale.status,
          statusText: stale.statusText,
          headers: staleHeaders,
        });
      };

      try {
        const isSafeMethod = request.method === 'GET' || request.method === 'HEAD';
        const maxEdgeRetries = isSafeMethod ? 3 : 0;
        let response;
        let lastFetchError = null;

        for (let attempt = 0; attempt <= maxEdgeRetries; attempt++) {
          try {
            response = await fetch(backendUrl, init);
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

        // If upstream is throttled/restarting on a cached GET route, serve the last known-good edge cache copy
        if ([429, 502, 503, 504].includes(response.status)) {
          const staleRes = await serveStaleIfAvailable();
          if (staleRes) return staleRes;
        }

        if ([429, 502, 503, 504].includes(response.status) && !contentType.includes('application/json')) {
          const retryAfter = response.headers.get('retry-after');
          const message =
            response.status === 429
              ? 'Server is busy waking up. Please try again in a few seconds.'
              : 'Backend server is waking up or temporarily unavailable. Please try again in a moment.';
          const errHeaders = withCorsHeaders({ 'Content-Type': 'application/json' }, allowedOrigin);
          if (response.status === 429) {
            errHeaders.set('Retry-After', retryAfter || '5');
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

        const resHeaders = withCorsHeaders(response.headers, allowedOrigin);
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
      } catch {
        const staleRes = await serveStaleIfAvailable();
        if (staleRes) return staleRes;
        return new Response(
          JSON.stringify({
            success: false,
            code: 'BACKEND_UNAVAILABLE',
            message: 'Backend server is temporarily unavailable. Please try again in a moment.',
          }),
          {
            status: 502,
            headers: withCorsHeaders({ 'Content-Type': 'application/json' }, allowedOrigin),
          }
        );
      }
    }

    if (isSensitiveStaticPath(normalizedPath)) {
      return new Response(JSON.stringify({ success: false, message: 'Access forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Serve static frontend files (React SPA)
    return env.ASSETS.fetch(request);
  },
};
