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

const sessionMemStorage = new Map();
global.sessionStorage = {
  getItem: (k) => (sessionMemStorage.has(k) ? sessionMemStorage.get(k) : null),
  setItem: (k, v) => sessionMemStorage.set(k, String(v)),
  removeItem: (k) => sessionMemStorage.delete(k),
  clear: () => sessionMemStorage.clear()
};

import api, {
  attachRecoveryInterceptors,
  setAccessToken,
  getAccessToken,
  sendLogoutBeacon,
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

test('401 on protected route clears in-memory token immediately without calling /auth/refresh', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();
  setAccessToken('expired-token');

  let refreshCalls = 0;
  const client = axios.create({ baseURL: '/api' });
  client.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') {
      refreshCalls++;
    }
    throw createResponseError(config, 401, { code: 'TOKEN_EXPIRED', message: 'Expired' });
  };

  attachRecoveryInterceptors(client, { isProd: true, maxRetries: 1 });

  await assert.rejects(client.get('/bookings/my-bookings', { headers: { Authorization: 'Bearer expired-token' } }));
  assert.equal(refreshCalls, 0);
  assert.equal(getAccessToken(), null);
});

test('sendLogoutBeacon posts token in JSON body via navigator.sendBeacon and falls back to keepalive fetch', async () => {
  const prevWindow = global.window;
  const prevNav = global.navigator;
  const prevFetch = global.fetch;

  const beaconCalls = [];
  const fetchCalls = [];
  global.window = {};
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {
      sendBeacon: (url, body) => {
        beaconCalls.push({ url, body });
        return beaconCalls.length === 1;
      }
    }
  });
  global.fetch = async (url, opts) => {
    fetchCalls.push({ url, opts });
    return { ok: true };
  };

  try {
    assert.equal(sendLogoutBeacon('jwt_abc'), true);
    assert.equal(beaconCalls.length, 1);
    assert.equal(beaconCalls[0].url, '/api/auth/logout');
    assert.deepEqual(JSON.parse(await beaconCalls[0].body.text()), { token: 'jwt_abc' });
    assert.equal(fetchCalls.length, 0);

    // When sendBeacon returns false, fall back to keepalive fetch
    assert.equal(sendLogoutBeacon('jwt_xyz'), true);
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/auth/logout');
    assert.equal(fetchCalls[0].opts.keepalive, true);
    assert.deepEqual(JSON.parse(fetchCalls[0].opts.body), { token: 'jwt_xyz' });
  } finally {
    global.window = prevWindow;
    Object.defineProperty(global, 'navigator', { configurable: true, value: prevNav });
    global.fetch = prevFetch;
  }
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

test('Ephemeral auth: restoreSession clears legacy storage and never restores logged-in session', async () => {
  _resetRefreshStateForTest();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('homely_has_session', '1');
  localStorage.setItem('homely_token', 'legacy-token');
  localStorage.setItem('homely_user', JSON.stringify({ _id: 'u1' }));
  sessionStorage.setItem('homely_token', 'legacy-session-token');
  sessionStorage.setItem('homely_has_session', '1');

  const initial = authReducer(undefined, { type: '@@INIT' });
  assert.equal(initial.sessionChecking, false);
  assert.equal(initial.isAuthenticated, false);
  assert.equal(initial.user, null);

  const action = await restoreSession()(() => {}, () => ({}), undefined);
  assert.equal(action.type, 'auth/restoreSession/fulfilled');
  assert.equal(action.payload.restored, false);
  assert.equal(localStorage.getItem('homely_token'), null);
  assert.equal(localStorage.getItem('homely_user'), null);
  assert.equal(localStorage.getItem('homely_has_session'), null);
  assert.equal(sessionStorage.getItem('homely_token'), null);
  assert.equal(sessionStorage.getItem('homely_has_session'), null);
  assert.equal(getAccessToken(), null);

  const nextState = authReducer(initial, action);
  assert.equal(nextState.isAuthenticated, false);
  assert.equal(nextState.user, null);
  assert.equal(nextState.sessionChecking, false);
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

test('auth request interceptor attaches Authorization Bearer token from memory only', async () => {
  _resetRefreshStateForTest();
  setAccessToken('mem_jwt_123');
  const origAdapter = api.defaults.adapter;
  let seenAuth = null;
  let seenWithCreds = null;
  try {
    api.defaults.adapter = async (config) => {
      seenAuth = config.headers?.Authorization || config.headers?.authorization || null;
      seenWithCreds = config.withCredentials;
      return { status: 200, data: { success: true }, headers: {}, config };
    };
    await api.get('/auth/me');
    assert.equal(seenAuth, 'Bearer mem_jwt_123');
    assert.equal(seenWithCreds, false);
  } finally {
    api.defaults.adapter = origAdapter;
    setAccessToken(null);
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
