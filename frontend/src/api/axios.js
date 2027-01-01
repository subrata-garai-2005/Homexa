// Always use same-origin /api — Worker handles both static files and API proxy
import axios from 'axios';

let storeInstance = null;
let inMemoryAccessToken = null;
let refreshPromise = null;

export const injectStore = (store) => {
  storeInstance = store;
};

export const setAccessToken = (token) => {
  inMemoryAccessToken = token || null;
};

export const getAccessToken = () => inMemoryAccessToken;

export const sanitizeCachedUser = (user) => {
  if (!user || typeof user !== 'object') return null;
  return {
    _id: user._id || null,
    name: typeof user.name === 'string' ? user.name : '',
    avatar: typeof user.avatar === 'string' ? user.avatar : '',
    theme: user.theme === 'dark' || user.theme === 'light' ? user.theme : ''
  };
};

export const clearAuthTokens = () => {
  inMemoryAccessToken = null;
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('homely_token');
    localStorage.removeItem('homely_user');
    localStorage.removeItem('homely_has_session');
    localStorage.removeItem('homexa_cached_properties_v1');
  }
};

export const isJwtExpiringSoon = (token, bufferMs = 15000) => {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('utf8');
    const payload = JSON.parse(json);
    if (!payload.exp) return false;
    return payload.exp * 1000 <= Date.now() + bufferMs;
  } catch {
    return false;
  }
};

const api = axios.create({
  baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '/api',
  withCredentials: true,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json'
  }
});

const isAuthControlRoute = (url = '') =>
  url.includes('/auth/login') ||
  url.includes('/auth/register') ||
  url.includes('/auth/refresh') ||
  url.includes('/auth/logout') ||
  url.includes('/auth/password');

const isAuthEntryRoute = (url = '') =>
  url.includes('/auth/login');

const isIdempotentMethod = (method = 'get') => {
  const m = String(method).toLowerCase();
  return m === 'get' || m === 'head' || m === 'options';
};

const runWithRefreshLock = async (fn) => {
  if (typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function') {
    return navigator.locks.request('homexa_auth_refresh', { mode: 'exclusive' }, fn);
  }
  return fn();
};

export const postRefreshWithRetry = async (httpClient = api) => {
  const maxAttempts = 3;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await httpClient.post('/auth/refresh', {}, {
        _skipAuthRefresh: true,
        withCredentials: true
      });
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      const isRefreshRace = status === 409;
      const isTransientWake = !err?.response || status === 502 || status === 503 || status === 504;
      if ((!isRefreshRace && !isTransientWake) || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = isRefreshRace ? 400 * attempt : 1000 * attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
};

/**
 * Single-flight refresh helper: guarantees only ONE /auth/refresh request runs at a time
 * (both within the tab and across tabs via Web Locks when available).
 */
export const refreshAccessToken = async (httpClient = api) => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = runWithRefreshLock(async () => {
    try {
      const res = await postRefreshWithRetry(httpClient);
      const nextToken = res.data?.accessToken || res.data?.token;
      if (!nextToken) {
        throw new Error('Refresh response missing access token');
      }
      setAccessToken(nextToken);
      if (typeof localStorage !== 'undefined' && res.data?.user) {
        const safeUser = sanitizeCachedUser(res.data.user);
        if (safeUser) localStorage.setItem('homely_user', JSON.stringify(safeUser));
        localStorage.setItem('homely_has_session', '1');
      }
      if (storeInstance && res.data?.user) {
        storeInstance.dispatch({ type: 'auth/setUser', payload: res.data.user });
      }
      return nextToken;
    } catch (err) {
      const status = err?.response?.status;
      const isAuthRejection = status === 401 || status === 403;
      if (isAuthRejection) {
        const hadSession = typeof localStorage !== 'undefined' && localStorage.getItem('homely_has_session') === '1';
        clearAuthTokens();
        if (storeInstance) {
          storeInstance.dispatch({
            type: 'auth/sessionExpired',
            payload: hadSession
              ? (err?.response?.data?.message || 'Your session expired. Please log in again.')
              : null
          });
        }
      }
      throw err;
    } finally {
      refreshPromise = null;
    }
  });

  return refreshPromise;
};

api.interceptors.request.use(
  async (config) => {
    const skipRefresh = config._skipAuthRefresh || isAuthControlRoute(config.url || '');
    const hasSessionHint = typeof localStorage !== 'undefined' && localStorage.getItem('homely_has_session') === '1';

    if (!skipRefresh && inMemoryAccessToken && isJwtExpiringSoon(inMemoryAccessToken) && hasSessionHint) {
      try {
        await refreshAccessToken(api);
      } catch {
        // Let the request proceed unauthenticated or fail naturally if protected
      }
    }

    if (inMemoryAccessToken && !skipRefresh) {
      config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type');
      } else {
        delete config.headers['Content-Type'];
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const waitWithJitter = (baseMs) =>
  new Promise((resolve) => setTimeout(resolve, baseMs + Math.floor(Math.random() * 400)));

/**
 * Installs response recovery interceptors on an Axios instance (exported for testing too).
 */
export const attachRecoveryInterceptors = (client, options = {}) => {
  const {
    isProd = Boolean(typeof import.meta !== 'undefined' && import.meta.env?.PROD),
    maxRetries = 6,
    maxRateLimitRetries = 6
  } = options;

  return client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const config = error?.config;
      const status = error?.response?.status;

      // 1. Timeout normalization
      if (error?.code === 'ECONNABORTED') {
        error.message = 'Request timed out. The server may be waking up — please try again.';
      }

      // 2. Safe retry / backoff for idempotent GET/HEAD/OPTIONS, plus auth login ONLY when upstream proxy hasn't booted yet
      const isTransientColdStart = !error?.response || status === 502 || status === 503 || status === 504;
      const isProxyWakeup429 = status === 429 && error?.response?.data?.code === 'RATE_LIMITED';
      const canRetryColdStart = isIdempotentMethod(config?.method) || (isProd && isAuthEntryRoute(config?.url || ''));
      if (
        isProd &&
        config &&
        !config._skipColdStartRetry &&
        canRetryColdStart &&
        isTransientColdStart &&
        (config._retryCount || 0) < maxRetries
      ) {
        config._retryCount = (config._retryCount || 0) + 1;
        const delayMs = Math.min(1500 * config._retryCount, 8000);
        await waitWithJitter(delayMs);
        return client.request(config);
      }

      if (
        status === 429 &&
        config &&
        !config._skipRateLimitRetry &&
        (isIdempotentMethod(config.method) || (isProd && isAuthEntryRoute(config.url || '') && isProxyWakeup429)) &&
        (config._rateLimitRetries || 0) < maxRateLimitRetries
      ) {
        config._rateLimitRetries = (config._rateLimitRetries || 0) + 1;
        const retryAfterSec = Number(error.response?.headers?.['retry-after']);
        const progressiveMs = Math.min(1500 * config._rateLimitRetries, 6000);
        const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.max(Math.min(retryAfterSec * 1000, 5000), progressiveMs)
          : progressiveMs;
        await waitWithJitter(delayMs);
        return client.request(config);
      }

      // 3. Single-flight access token refresh on 401 (never on auth endpoints or already-retried requests)
      if (
        status === 401 &&
        config &&
        !config._retry &&
        !config._skipAuthRefresh &&
        !isAuthControlRoute(config.url || '')
      ) {
        config._retry = true;
        try {
          const freshToken = await refreshAccessToken(client);
          config.headers = config.headers || {};
          config.headers.Authorization = `Bearer ${freshToken}`;
          return client.request(config);
        } catch (refreshErr) {
          return Promise.reject(refreshErr);
        }
      }

      // 4. Friendly messages for 502/503/504
      if (status === 502 || status === 503 || status === 504) {
        if (!error.response.data || typeof error.response.data !== 'object') {
          error.response.data = {};
        }
        if (!error.response.data.message) {
          error.response.data.message = 'Backend server is waking up or temporarily unavailable. Please try again in a moment.';
        }
        error.message = error.response.data.message;
      }

      // 5. Friendly message for 429 rate limits
      if (status === 429) {
        const rawText = typeof error.response.data === 'string' ? error.response.data.trim() : '';
        if (!error.response.data || typeof error.response.data !== 'object') {
          error.response.data = {};
        }
        const retryAfter = error.response.headers?.['retry-after'];
        const defaultMsg =
          error.response.data.message ||
          (!rawText.startsWith('<') && rawText) ||
          (retryAfter
            ? `Server is busy right now. Please wait ${retryAfter} seconds and try again.`
            : 'Too many requests right now. Please wait a few seconds and try again.');
        error.response.data.message = defaultMsg;
        error.message = defaultMsg;
      }

      return Promise.reject(error);
    }
  );
};

attachRecoveryInterceptors(api);

export const _resetRefreshStateForTest = () => {
  refreshPromise = null;
  inMemoryAccessToken = null;
};

export default api;
