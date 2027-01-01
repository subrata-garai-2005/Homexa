import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { attachRecoveryInterceptors, postRefreshWithRetry } from '../src/api/axios.js';

test('PUT /api/auth/password returning 401 does not trigger token refresh or retry', async () => {
  let refreshCalls = 0;
  let pwCalls = 0;
  const client = axios.create({
    baseURL: '/api',
    adapter: async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        return { status: 200, data: { accessToken: 'new' }, headers: {}, config };
      }
      if (config.url === '/auth/password') {
        pwCalls += 1;
        const err = new Error('wrong password');
        err.config = config;
        err.response = { status: 401, data: { message: 'Current password is incorrect' }, headers: {} };
        throw err;
      }
      throw new Error('unexpected ' + config.url);
    }
  });
  attachRecoveryInterceptors(client, { isProd: true });

  await assert.rejects(() => client.put('/auth/password', { currentPassword: 'bad', newPassword: 'good' }));
  assert.equal(pwCalls, 1);
  assert.equal(refreshCalls, 0);
});

test('postRefreshWithRetry recovers from concurrent 409 REFRESH_IN_PROGRESS', async () => {
  let calls = 0;
  const client = axios.create({
    baseURL: '/api',
    adapter: async (config) => {
      calls += 1;
      if (calls === 1) {
        const err = new Error('race');
        err.config = config;
        err.response = { status: 409, data: { code: 'REFRESH_IN_PROGRESS' }, headers: {} };
        throw err;
      }
      return { status: 200, data: { accessToken: 'tok_ok', user: { _id: 'u1' } }, headers: {}, config };
    }
  });

  const res = await postRefreshWithRetry(client);
  assert.equal(calls, 2);
  assert.equal(res.data.accessToken, 'tok_ok');
});
