import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';

// Mock localStorage before importing authSlice / axios helpers
const memoryStorage = new Map();
global.localStorage = {
  getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
  setItem: (k, v) => memoryStorage.set(k, String(v)),
  removeItem: (k) => memoryStorage.delete(k),
  clear: () => memoryStorage.clear()
};

import api, {
  attachRecoveryInterceptors,
  setAccessToken,
  getAccessToken,
  isJwtExpiringSoon,
  _resetRefreshStateForTest
} from '../src/api/axios.js';
import authReducer, { restoreSession } from '../src/store/slices/authSlice.js';
import { fetchProperties, invalidatePropertiesCache } from '../src/store/slices/propertySlice.js';
import { RANDOM_STAYS } from '../src/data/mockStays.js';

const createFakeJwt = (expOffsetSec) => {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    id: 'user-1',
    exp: Math.floor(Date.now() / 1000) + expOffsetSec
  })).toString('base64url');
  return `${header}.${payload}.sig`;
};

const createResponseError = (config, status, data = {}, code) => {
  const err = new Error(`HTTP ${status}`);
  err.config = config;
  if (code) err.code = code;
  if (status) {
    err.response = { status, data, headers: {} };
  }
  return err;
};

test('Single-flight token refresh: 5 concurrent 401s trigger only ONE /auth/refresh and all retry cleanly', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();
  localStorage.setItem('homely_has_session', '1');
  setAccessToken('expired-token');

  let refreshCalls = 0;
  let currentToken = 'expired-token';
  const freshToken = createFakeJwt(900);

  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') {
      refreshCalls++;
      await new Promise((r) => setTimeout(r, 20));
      currentToken = freshToken;
      return {
        status: 200,
        data: { accessToken: freshToken, user: { _id: 'u1', name: 'Alice' } },
        headers: {},
        config
      };
    }

    const authHeader = config.headers?.Authorization || config.headers?.authorization;
    if (authHeader !== `Bearer ${freshToken}` && currentToken !== freshToken) {
      throw createResponseError(config, 401, { code: 'TOKEN_EXPIRED', message: 'Expired' });
    }
    if (authHeader !== `Bearer ${freshToken}`) {
      throw createResponseError(config, 401, { code: 'TOKEN_EXPIRED', message: 'Expired' });
    }

    return { status: 200, data: { ok: true, url: config.url }, headers: {}, config };
  };

  attachRecoveryInterceptors(client, { isProd: true, maxRetries: 1 });

  const results = await Promise.all([
    client.get('/bookings/my-bookings', { headers: { Authorization: 'Bearer expired-token' } }),
    client.get('/auth/profile', { headers: { Authorization: 'Bearer expired-token' } }),
    client.get('/auth/wishlist', { headers: { Authorization: 'Bearer expired-token' } }),
    client.get('/properties/host/my-properties', { headers: { Authorization: 'Bearer expired-token' } }),
    client.get('/bookings/host-bookings', { headers: { Authorization: 'Bearer expired-token' } })
  ]);

  assert.equal(refreshCalls, 1);
  assert.equal(results.length, 5);
  results.forEach((r) => assert.equal(r.data.ok, true));
  assert.equal(getAccessToken(), freshToken);
});

test('Infinite refresh loop prevention: failed /auth/refresh rejects without looping and clears session', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();
  localStorage.setItem('homely_has_session', '1');
  localStorage.setItem('homely_user', JSON.stringify({ _id: 'u1' }));
  setAccessToken('expired-token');

  let refreshCalls = 0;
  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') {
      refreshCalls++;
      throw createResponseError(config, 401, { code: 'REFRESH_TOKEN_EXPIRED', message: 'Expired after 1 year' });
    }
    throw createResponseError(config, 401, { code: 'TOKEN_EXPIRED' });
  };

  attachRecoveryInterceptors(client, { isProd: false });

  await assert.rejects(client.get('/auth/profile'));
  assert.equal(refreshCalls, 1);
  assert.equal(getAccessToken(), null);
  assert.equal(localStorage.getItem('homely_has_session'), null);
});

test('Safe cold-start retry: retries idempotent GET on 503, never retries POST mutations', async () => {
  _resetRefreshStateForTest();
  let getAttempts = 0;
  let postAttempts = 0;

  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/properties') {
      getAttempts++;
      if (getAttempts === 1) {
        throw createResponseError(config, 503, {});
      }
      return { status: 200, data: { success: true, properties: [] }, headers: {}, config };
    }
    if (config.url === '/bookings') {
      postAttempts++;
      throw createResponseError(config, 503, {});
    }
    return { status: 200, data: {}, headers: {}, config };
  };

  attachRecoveryInterceptors(client, { isProd: true, maxRetries: 2 });

  const res = await client.get('/properties');
  assert.equal(getAttempts, 2);
  assert.equal(res.data.success, true);

  await assert.rejects(client.post('/bookings', { propertyId: '1' }));
  assert.equal(postAttempts, 1);
});

test('Safe 429 recovery: retries idempotent GET once on 429, never retries POST on 429', async () => {
  _resetRefreshStateForTest();
  let get429 = 0;
  let post429 = 0;

  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/properties') {
      get429++;
      if (get429 === 1) {
        const err = createResponseError(config, 429, '<html>Too many requests</html>');
        err.response.headers = { 'retry-after': '1' };
        throw err;
      }
      return { status: 200, data: { success: true, properties: [] }, headers: {}, config };
    }
    if (config.url === '/bookings') {
      post429++;
      throw createResponseError(config, 429, {});
    }
    return { status: 200, data: {}, headers: {}, config };
  };

  attachRecoveryInterceptors(client, { isProd: true });

  const res = await client.get('/properties');
  assert.equal(get429, 2);
  assert.equal(res.data.success, true);

  await assert.rejects(client.post('/bookings', { propertyId: '1' }));
  assert.equal(post429, 1);
});

test('JWT expiry helper accurately flags expired and soon-to-expire tokens', () => {
  const expired = createFakeJwt(-60);
  const expiringSoon = createFakeJwt(5);
  const valid = createFakeJwt(600);

  assert.equal(isJwtExpiringSoon(expired), true);
  assert.equal(isJwtExpiringSoon(expiringSoon), true);
  assert.equal(isJwtExpiringSoon(valid), false);
});

test('Browser restart & 1-year inactivity session restore behavior', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();

  // Case 1: Browser restart with valid HttpOnly cookie restores session in memory only
  localStorage.setItem('homely_has_session', '1');
  localStorage.setItem('homely_token', 'legacy-stale-token'); // should be wiped

  const origAdapter = api.defaults.adapter;
  const freshToken = createFakeJwt(900);
  try {
    // Case 0: sessionChecking starts true so ProtectedRoute shows loader until /me completes
    assert.equal(authReducer(undefined, { type: '@@INIT' }).sessionChecking, true);

    // Case 1a: Valid httpOnly accessToken cookie restores via /auth/me without rotating refresh token or needing localStorage hint
    localStorage.clear();
    let refreshCalledInCase1a = false;
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          data: { success: true, user: { _id: 'u1', name: 'Cookie User' } },
          headers: {},
          config
        };
      }
      if (config.url === '/auth/refresh') {
        refreshCalledInCase1a = true;
      }
      throw new Error('Unexpected call: ' + config.url);
    };
    const meAction = await restoreSession()(() => {}, () => ({}), undefined);
    assert.equal(meAction.type, 'auth/restoreSession/fulfilled');
    assert.equal(refreshCalledInCase1a, false);
    const meState = authReducer(undefined, meAction);
    assert.equal(meState.isAuthenticated, true);
    assert.equal(meState.sessionChecking, false);
    assert.equal(meState.user.name, 'Cookie User');

    // Case 1b: Expired access cookie falls back to /auth/refresh and restores session in memory only
    localStorage.setItem('homely_has_session', '1');
    localStorage.setItem('homely_token', 'legacy-stale-token'); // should be wiped
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/me') {
        throw createResponseError(config, 401, { code: 'TOKEN_EXPIRED' });
      }
      if (config.url === '/auth/refresh') {
        return {
          status: 200,
          data: { accessToken: freshToken, user: { _id: 'u1', name: 'Restored User' } },
          headers: {},
          config
        };
      }
      throw new Error('Unexpected call: ' + config.url);
    };

    const action = await restoreSession()(() => {}, () => ({}), undefined);
    assert.equal(action.type, 'auth/restoreSession/fulfilled');
    assert.equal(localStorage.getItem('homely_token'), null);
    assert.equal(getAccessToken(), freshToken);

    const nextState = authReducer(undefined, action);
    assert.equal(nextState.isAuthenticated, true);
    assert.equal(nextState.user.name, 'Restored User');

    // Case 2: Returning after 1 year -> both /auth/me and /auth/refresh return 401
    api.defaults.adapter = async (config) => {
      throw createResponseError(config, 401, {
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Your session has expired. Please log in again.'
      });
    };

    const expiredAction = await restoreSession()(() => {}, () => ({}), undefined);
    assert.equal(expiredAction.type, 'auth/restoreSession/rejected');
    const expiredState = authReducer(undefined, expiredAction);
    assert.equal(expiredState.isAuthenticated, false);
    assert.equal(expiredState.user, null);
    assert.match(expiredState.sessionExpiredReason, /expired/i);

    // Case 3: Brand-new logged-out visitor (no localStorage hint) gets no scary expiration banner
    localStorage.clear();
    const guestAction = await restoreSession()(() => {}, () => ({}), undefined);
    assert.equal(guestAction.type, 'auth/restoreSession/fulfilled');
    assert.equal(guestAction.payload.restored, false);
    const guestState = authReducer(undefined, guestAction);
    assert.equal(guestState.isAuthenticated, false);
    assert.equal(guestState.sessionChecking, false);
    assert.equal(guestState.sessionExpiredReason, null);
  } finally {
    api.defaults.adapter = origAdapter;
  }
});

test('Fallback stays amenities normalize safely without TypeError (e.replace regression check)', () => {
  assert.equal(RANDOM_STAYS.length, 10);
  const kerala = RANDOM_STAYS.find(s => s._id === 'stay-kerala-07');
  assert.ok(kerala);
  const uniqueCovers = new Set(RANDOM_STAYS.map(s => s.images?.[0]?.url));
  assert.equal(uniqueCovers.size, 10);
  for (const stay of RANDOM_STAYS) {
    assert.ok(stay.images?.[0]?.url?.startsWith('/assets/stays/'));
    for (const amenity of stay.amenities) {
      const label = typeof amenity === 'string'
        ? amenity.replace(/_/g, ' ')
        : String(amenity?.name || amenity?.icon || '').replace(/_/g, ' ');
      assert.ok(label.length > 0);
    }
  }
});

test('Transient 429 on restoreSession preserves session hint without false expiration notice', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();
  localStorage.setItem('homely_has_session', '1');
  localStorage.setItem('homely_user', JSON.stringify({ _id: 'u1', name: 'Alice' }));

  const origAdapter = api.defaults.adapter;
  try {
    api.defaults.adapter = async (config) => {
      throw createResponseError(config, 429, { message: 'Server is busy waking up.' });
    };

    const action = await restoreSession()(() => {}, () => ({}), undefined);
    assert.equal(action.type, 'auth/restoreSession/rejected');
    assert.equal(action.payload, null);
    assert.equal(localStorage.getItem('homely_has_session'), '1');

    const state = authReducer(undefined, action);
    assert.equal(state.sessionExpiredReason, null);
  } finally {
    api.defaults.adapter = origAdapter;
  }
});

test('Concurrent identical fetchProperties dispatches are deduplicated into one HTTP request', async () => {
  invalidatePropertiesCache();
  let calls = 0;
  const origAdapter = api.defaults.adapter;
  try {
    api.defaults.adapter = async (config) => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return {
        status: 200,
        data: { success: true, properties: [{ _id: 'p1', title: 'Villa' }], pagination: { total: 1, page: 1, pages: 1 } },
        headers: {},
        config
      };
    };

    const [a1, a2] = await Promise.all([
      fetchProperties({ limit: 8 })(() => {}, () => ({}), undefined),
      fetchProperties({ limit: 8 })(() => {}, () => ({}), undefined)
    ]);

    assert.equal(calls, 1);
    assert.equal(a1.payload.properties[0]._id, 'p1');
    assert.equal(a2.payload.properties[0]._id, 'p1');
  } finally {
    api.defaults.adapter = origAdapter;
    invalidatePropertiesCache();
  }
});

test('FormData uploads drop hardcoded Content-Type so multipart boundary is generated automatically', async () => {
  const origAdapter = api.defaults.adapter;
  let seenContentType = 'unset';
  try {
    api.defaults.adapter = async (config) => {
      seenContentType = config.headers?.['Content-Type'] ?? config.headers?.get?.('Content-Type') ?? null;
      return { status: 200, data: { success: true }, headers: {}, config };
    };
    const fd = new FormData();
    fd.append('title', 'Test Stay');
    await api.post('/properties', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    assert.notEqual(seenContentType, 'multipart/form-data');
    assert.notEqual(seenContentType, 'application/json');
  } finally {
    api.defaults.adapter = origAdapter;
  }
});

test('Wake-up resilience: GET retries multiple sequential 429s and login retries proxy RATE_LIMITED 429 only', async () => {
  _resetRefreshStateForTest();
  let getCalls = 0;
  let loginProxyCalls = 0;
  let loginAppCalls = 0;

  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/properties') {
      getCalls++;
      if (getCalls <= 2) {
        const err = createResponseError(config, 429, {
          success: false,
          code: 'RATE_LIMITED',
          message: 'Server is busy waking up. Please try again in a few seconds.'
        });
        err.response.headers = { 'retry-after': '0.01' };
        throw err;
      }
      return { status: 200, data: { success: true, properties: [] }, headers: {}, config };
    }
    const parsedData = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    if (config.url === '/auth/login' && parsedData?.mode === 'proxy_wakeup') {
      loginProxyCalls++;
      if (loginProxyCalls === 1) {
        const err = createResponseError(config, 429, {
          success: false,
          code: 'RATE_LIMITED',
          message: 'Server is busy waking up.'
        });
        err.response.headers = { 'retry-after': '0.01' };
        throw err;
      }
      return { status: 200, data: { success: true }, headers: {}, config };
    }
    if (config.url === '/auth/login' && parsedData?.mode === 'app_limiter') {
      loginAppCalls++;
      throw createResponseError(config, 429, {
        success: false,
        message: 'Too many login or registration attempts.'
      });
    }
    return { status: 200, data: {}, headers: {}, config };
  };

  attachRecoveryInterceptors(client, { isProd: true, maxRetries: 3, maxRateLimitRetries: 3 });

  const propRes = await client.get('/properties');
  assert.equal(getCalls, 3);
  assert.equal(propRes.data.success, true);

  const loginRes = await client.post('/auth/login', { mode: 'proxy_wakeup' });
  assert.equal(loginProxyCalls, 2);
  assert.equal(loginRes.data.success, true);

  await assert.rejects(client.post('/auth/login', { mode: 'app_limiter' }));
  assert.equal(loginAppCalls, 1);
});

test('fetchProperties returns real backend results only with zero preview-stay fillers', async () => {
  const origAdapter = api.defaults.adapter;
  api.defaults.adapter = async (config) => ({
    status: 200,
    data: { success: true, properties: [], pagination: { total: 0, page: 1, pages: 1, limit: 12 } },
    headers: {},
    config
  });
  try {
    const { fetchProperties, invalidatePropertiesCache } = await import('../src/store/slices/propertySlice.js');
    invalidatePropertiesCache();
    const unfiltered = await fetchProperties({ limit: 12 })(() => {}, () => ({}), undefined);
    assert.equal(unfiltered.payload.isPreview, false);
    assert.equal(unfiltered.payload.properties.length, 0);

    const filtered = await fetchProperties({ search: 'zzznomatch', limit: 12 })(() => {}, () => ({}), undefined);
    assert.equal(filtered.payload.isPreview, false);
    assert.equal(filtered.payload.properties.length, 0);
  } finally {
    api.defaults.adapter = origAdapter;
  }
});
