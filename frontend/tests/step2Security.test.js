import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  attachRecoveryInterceptors,
  clearAuthTokens,
  sanitizeCachedUser
} from '../src/api/axios.js';

test('sanitizeCachedUser strips sensitive profile, role, and payoutDetails fields', () => {
  const safe = sanitizeCachedUser({
    _id: 'u123',
    name: 'Subrata',
    email: 'subrata@example.com',
    phone: '9876543210',
    role: 'admin',
    isHost: true,
    avatar: 'https://ik.imagekit.io/demo/a.webp',
    theme: 'dark',
    payoutDetails: { upiId: 'user@okaxis', accountNumberLast4: '9012', ifscCode: 'HDFC0001234' },
    wishlist: ['p1']
  });

  assert.deepEqual(safe, {
    _id: 'u123',
    name: 'Subrata',
    avatar: 'https://ik.imagekit.io/demo/a.webp',
    theme: 'dark'
  });
  assert.equal(sanitizeCachedUser(null), null);
});

test('clearAuthTokens removes cached property storage along with auth keys', () => {
  const store = new Map([
    ['homely_token', 'old'],
    ['homely_user', '{}'],
    ['homely_has_session', '1'],
    ['homexa_cached_properties_v1', '[{"_id":"p1"}]']
  ]);
  const prevStorage = global.localStorage;
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    clearAuthTokens();
    assert.equal(store.size, 0);
  } finally {
    global.localStorage = prevStorage;
  }
});

test('attachRecoveryInterceptors never retries POST /auth/register on 503 or proxy 429', async () => {
  let calls = 0;
  const client = axios.create({
    baseURL: '/api',
    adapter: async (config) => {
      calls += 1;
      const status = calls === 1 ? 503 : 429;
      const err = new Error('transient');
      err.config = config;
      err.response = { status, data: { code: 'RATE_LIMITED', message: 'busy' }, headers: {} };
      throw err;
    }
  });
  attachRecoveryInterceptors(client, { isProd: true, maxRetries: 2, maxRateLimitRetries: 2 });

  await assert.rejects(() => client.post('/auth/register', { email: 'a@b.com' }));
  assert.equal(calls, 1);

  await assert.rejects(() => client.post('/auth/register', { email: 'a@b.com' }));
  assert.equal(calls, 2);
});
