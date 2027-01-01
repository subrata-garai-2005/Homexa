import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.JWT_ACCESS_EXPIRE = '15m';
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.NODE_ENV = 'test';

import User from '../src/models/User.js';
import RefreshToken from '../src/models/RefreshToken.js';
import {
  login,
  register,
  refreshSession,
  logout,
  logoutAll,
  hashRefreshToken,
  REFRESH_COOKIE_NAME
} from '../src/controllers/authController.js';
import { protect } from '../src/middleware/auth.js';

const createMockRes = () => {
  const cookies = {};
  const clearedCookies = [];
  let statusCode = 200;
  let body = null;

  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
    cookie(name, val, opts) {
      cookies[name] = { val, opts };
      return this;
    },
    clearCookie(name, opts) {
      clearedCookies.push({ name, opts });
      delete cookies[name];
      return this;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get cookies() {
      return cookies;
    },
    get clearedCookies() {
      return clearedCookies;
    }
  };
};

// In-memory store backing User & RefreshToken Mongoose model methods for unit/integration tests
const setupInMemoryAuthModels = () => {
  const users = new Map();
  const tokens = new Map(); // tokenHash -> doc

  const origUserFindOne = User.findOne;
  const origUserFindById = User.findById;
  const origUserCreate = User.create;
  const origUserUpdateOne = User.updateOne;
  const origTokenCreate = RefreshToken.create;
  const origTokenFindOne = RefreshToken.findOne;
  const origTokenFindOneAndUpdate = RefreshToken.findOneAndUpdate;
  const origTokenUpdateOne = RefreshToken.updateOne;
  const origTokenUpdateMany = RefreshToken.updateMany;

  const makeTokenDoc = (data) => ({
    ...data,
    save: async function () {
      tokens.set(this.tokenHash, this);
      return this;
    }
  });

  User.create = async (doc) => {
    const _id = new mongoose.Types.ObjectId();
    const userObj = {
      _id,
      name: doc.name,
      email: doc.email,
      avatar: '',
      role: 'guest',
      isHost: false,
      phone: doc.phone || '',
      bio: '',
      wishlist: [],
      comparePassword: async (pw) => pw === doc.password
    };
    users.set(_id.toString(), userObj);
    return userObj;
  };

  User.findOne = (query) => {
    const found = [...users.values()].find(u => u.email === query.email) || null;
    return {
      select: async () => found,
      then: (resolve, reject) => Promise.resolve(found).then(resolve, reject)
    };
  };

  User.findById = (id) => {
    const found = users.get(String(id)) || null;
    return {
      select: async () => found,
      then: (resolve, reject) => Promise.resolve(found).then(resolve, reject)
    };
  };

  User.updateOne = async (filter, update) => {
    const target = users.get(String(filter._id));
    if (target && update?.$inc?.tokenVersion) {
      target.tokenVersion = Number(target.tokenVersion || 0) + Number(update.$inc.tokenVersion);
      return { modifiedCount: 1 };
    }
    return { modifiedCount: 0 };
  };

  RefreshToken.create = async (doc) => {
    const stored = makeTokenDoc({ ...doc, revokedAt: null, revokedReason: null, replacedByHash: null });
    tokens.set(stored.tokenHash, stored);
    return stored;
  };

  RefreshToken.findOne = async (query) => {
    return tokens.get(query.tokenHash) || null;
  };

  RefreshToken.findOneAndUpdate = async (filter, update) => {
    const existing = tokens.get(filter.tokenHash);
    if (existing && (filter.revokedAt !== null || existing.revokedAt === null)) {
      const snapshot = { ...existing };
      Object.assign(existing, update.$set);
      return snapshot;
    }
    return null;
  };

  RefreshToken.updateOne = async (filter, update) => {
    const existing = tokens.get(filter.tokenHash);
    if (existing && (filter.revokedAt !== null || existing.revokedAt === null)) {
      Object.assign(existing, update.$set);
      return { modifiedCount: 1 };
    }
    return { modifiedCount: 0 };
  };

  RefreshToken.updateMany = async (filter, update) => {
    let count = 0;
    for (const doc of tokens.values()) {
      const matchFamily = !filter.familyId || doc.familyId === filter.familyId;
      const matchUser = !filter.user || String(doc.user) === String(filter.user);
      const matchRevoked = filter.revokedAt === undefined || doc.revokedAt === filter.revokedAt;
      if (matchFamily && matchUser && matchRevoked) {
        Object.assign(doc, update.$set);
        count++;
      }
    }
    return { modifiedCount: count };
  };

  return {
    users,
    tokens,
    restore() {
      User.findOne = origUserFindOne;
      User.findById = origUserFindById;
      User.create = origUserCreate;
      User.updateOne = origUserUpdateOne;
      RefreshToken.create = origTokenCreate;
      RefreshToken.findOne = origTokenFindOne;
      RefreshToken.findOneAndUpdate = origTokenFindOneAndUpdate;
      RefreshToken.updateOne = origTokenUpdateOne;
      RefreshToken.updateMany = origTokenUpdateMany;
    }
  };
};

test('Login issues short-lived access token + HttpOnly hashed refresh cookie', async () => {
  const store = setupInMemoryAuthModels();
  try {
    await User.create({ name: 'Alice', email: 'alice@example.com', password: 'password123' });

    const req = { body: { email: 'alice@example.com', password: 'password123' }, headers: {}, ip: '127.0.0.1' };
    const res = createMockRes();
    await login(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.accessToken);
    assert.equal(res.body.expiresIn, '15m');

    const decoded = jwt.verify(res.body.accessToken, process.env.JWT_SECRET);
    assert.equal(decoded.type, 'access');
    assert.ok(decoded.exp - decoded.iat <= 15 * 60);

    const cookie = res.cookies[REFRESH_COOKIE_NAME];
    assert.ok(cookie);
    assert.equal(cookie.opts.httpOnly, true);
    assert.equal(cookie.opts.sameSite, 'lax');
    assert.equal(cookie.opts.path, '/api/auth');
    assert.equal(cookie.opts.maxAge, 30 * 24 * 60 * 60 * 1000);

    const accessCookie = res.cookies.accessToken;
    assert.ok(accessCookie);
    assert.equal(accessCookie.val, res.body.accessToken);
    assert.equal(accessCookie.opts.httpOnly, true);
    assert.equal(accessCookie.opts.sameSite, 'lax');
    assert.equal(accessCookie.opts.path, '/api');
    assert.equal(accessCookie.opts.maxAge, 15 * 60 * 1000);

    // Stored token in DB must be SHA-256 hashed, never plaintext
    assert.equal(store.tokens.has(cookie.val), false);
    assert.equal(store.tokens.has(hashRefreshToken(cookie.val)), true);
  } finally {
    store.restore();
  }
});

test('protect middleware rejects expired access token with TOKEN_EXPIRED', async () => {
  const store = setupInMemoryAuthModels();
  try {
    const user = await User.create({ name: 'Bob', email: 'bob@example.com', password: 'password123' });
    const expiredToken = jwt.sign({ id: user._id, type: 'access' }, process.env.JWT_SECRET, { expiresIn: '-10s' });

    const req = { headers: { authorization: `Bearer ${expiredToken}` } };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'TOKEN_EXPIRED');
  } finally {
    store.restore();
  }
});

test('Refresh token rotation rotates token, revokes old token, and detects reuse', async () => {
  const store = setupInMemoryAuthModels();
  try {
    await User.create({ name: 'Carol', email: 'carol@example.com', password: 'password123' });

    const loginRes = createMockRes();
    await login({ body: { email: 'carol@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' }, loginRes);
    const token1 = loginRes.cookies[REFRESH_COOKIE_NAME].val;

    // 1. Valid refresh rotates token1 -> token2
    const refreshRes1 = createMockRes();
    await refreshSession({ cookies: { [REFRESH_COOKIE_NAME]: token1 }, headers: {}, ip: '1.2.3.4' }, refreshRes1);
    assert.equal(refreshRes1.statusCode, 200);
    assert.ok(refreshRes1.body.accessToken);

    const token2 = refreshRes1.cookies[REFRESH_COOKIE_NAME].val;
    assert.notEqual(token2, token1);

    const stored1 = store.tokens.get(hashRefreshToken(token1));
    assert.ok(stored1.revokedAt);
    assert.equal(stored1.revokedReason, 'rotated');
    assert.equal(stored1.replacedByHash, hashRefreshToken(token2));

    // 2. Reuse Detection: replaying revoked token1 must invalidate token2 too!
    const reuseRes = createMockRes();
    await refreshSession({ cookies: { [REFRESH_COOKIE_NAME]: token1 }, headers: {}, ip: '9.9.9.9' }, reuseRes);
    assert.equal(reuseRes.statusCode, 401);
    assert.equal(reuseRes.body.code, 'REFRESH_TOKEN_REUSED');

    const stored2 = store.tokens.get(hashRefreshToken(token2));
    assert.ok(stored2.revokedAt);
    assert.equal(stored2.revokedReason, 'token_reuse_detected');

    // 3. Subsequent attempt with token2 also fails
    const afterReuseRes = createMockRes();
    await refreshSession({ cookies: { [REFRESH_COOKIE_NAME]: token2 }, headers: {}, ip: '1.2.3.4' }, afterReuseRes);
    assert.equal(afterReuseRes.statusCode, 401);
  } finally {
    store.restore();
  }
});

test('Long inactivity (>30 days / 1 year): expired refresh token fails cleanly and clears cookie', async () => {
  const store = setupInMemoryAuthModels();
  try {
    await User.create({ name: 'Dave', email: 'dave@example.com', password: 'password123' });

    const loginRes = createMockRes();
    await login({ body: { email: 'dave@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' }, loginRes);
    const rawRefresh = loginRes.cookies[REFRESH_COOKIE_NAME].val;

    // Simulate 1 year passing
    const stored = store.tokens.get(hashRefreshToken(rawRefresh));
    stored.expiresAt = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

    const refreshRes = createMockRes();
    await refreshSession({ cookies: { [REFRESH_COOKIE_NAME]: rawRefresh }, headers: {}, ip: '1.2.3.4' }, refreshRes);

    assert.equal(refreshRes.statusCode, 401);
    assert.equal(refreshRes.body.code, 'REFRESH_TOKEN_EXPIRED');
    assert.deepEqual(
      refreshRes.clearedCookies.map((c) => c.name).sort(),
      ['accessToken', REFRESH_COOKIE_NAME].sort()
    );
    assert.equal(stored.revokedReason, 'expired');
  } finally {
    store.restore();
  }
});

test('Logout and logoutAll revoke refresh tokens and clear cookie', async () => {
  const store = setupInMemoryAuthModels();
  try {
    const regRes = createMockRes();
    await register(
      { body: { name: 'Eve', email: 'eve@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' },
      regRes
    );
    assert.equal(regRes.statusCode, 201);
    const tokenA = regRes.cookies[REFRESH_COOKIE_NAME].val;

    const loginResB = createMockRes();
    await login({ body: { email: 'eve@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' }, loginResB);
    const tokenB = loginResB.cookies[REFRESH_COOKIE_NAME].val;

    // Logout session A only
    const logoutRes = createMockRes();
    await logout({ cookies: { [REFRESH_COOKIE_NAME]: tokenA }, headers: {} }, logoutRes);
    assert.equal(logoutRes.statusCode, 200);
    assert.equal(store.tokens.get(hashRefreshToken(tokenA)).revokedReason, 'logout');
    assert.equal(store.tokens.get(hashRefreshToken(tokenB)).revokedAt, null);

    // Logout all remaining sessions
    const logoutAllRes = createMockRes();
    await logoutAll({ user: regRes.body.user, headers: {} }, logoutAllRes);
    assert.equal(logoutAllRes.statusCode, 200);
    assert.equal(store.tokens.get(hashRefreshToken(tokenB)).revokedReason, 'logout_all');
  } finally {
    store.restore();
  }
});
