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
    if (!target) return { modifiedCount: 0 };
    const currentVer = Number(target.tokenVersion ?? 0);
    const matchesDirect = filter.tokenVersion === undefined || currentVer === Number(filter.tokenVersion);
    const matchesOr = !filter.$or || filter.$or.some((cond) =>
      (cond.tokenVersion !== undefined && currentVer === Number(cond.tokenVersion)) ||
      (cond.tokenVersion?.$exists === false && target.tokenVersion === undefined)
    );
    if ((filter.$or ? matchesOr : matchesDirect) && update?.$inc?.tokenVersion) {
      target.tokenVersion = currentVer + Number(update.$inc.tokenVersion);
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

test('Login issues short-lived access token in JSON only, sets no auth cookies, and clears legacy cookies', async () => {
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

    // No auth cookies may be set; legacy cookies are explicitly cleared
    assert.equal(Object.keys(res.cookies).length, 0);
    assert.deepEqual(
      res.clearedCookies.map((c) => c.name).sort(),
      ['accessToken', REFRESH_COOKIE_NAME].sort()
    );
    assert.equal(store.tokens.size, 0);
  } finally {
    store.restore();
  }
});

test('protect middleware rejects expired access token and ignores cookie-only auth', async () => {
  const store = setupInMemoryAuthModels();
  try {
    const user = await User.create({ name: 'Bob', email: 'bob@example.com', password: 'password123' });
    const expiredToken = jwt.sign({ id: user._id, type: 'access' }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const validToken = jwt.sign({ id: user._id, tv: 0, type: 'access' }, process.env.JWT_SECRET, { expiresIn: '15m' });

    const req = { headers: { authorization: `Bearer ${expiredToken}` } };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'TOKEN_EXPIRED');

    const cookieReq = { headers: {}, cookies: { accessToken: validToken } };
    const cookieRes = createMockRes();
    let cookieNext = false;
    await protect(cookieReq, cookieRes, () => {
      cookieNext = true;
    });
    assert.equal(cookieNext, false);
    assert.equal(cookieRes.statusCode, 401);
    assert.equal(cookieRes.body.code, 'NO_TOKEN');
  } finally {
    store.restore();
  }
});

test('refreshSession is disabled and clears any legacy auth cookies', async () => {
  const refreshRes = createMockRes();
  await refreshSession({ cookies: { [REFRESH_COOKIE_NAME]: 'legacy', accessToken: 'legacy' }, headers: {}, ip: '1.2.3.4' }, refreshRes);

  assert.equal(refreshRes.statusCode, 401);
  assert.equal(refreshRes.body.code, 'REFRESH_DISABLED');
  assert.equal(Object.keys(refreshRes.cookies).length, 0);
  assert.deepEqual(
    refreshRes.clearedCookies.map((c) => c.name).sort(),
    ['accessToken', REFRESH_COOKIE_NAME].sort()
  );
});

test('logout with sendBeacon token in body immediately revokes JWT and ignores forged tokens', async () => {
  const store = setupInMemoryAuthModels();
  try {
    const user = await User.create({ name: 'Dave', email: 'dave@example.com', password: 'password123' });
    const loginRes = createMockRes();
    await login({ body: { email: 'dave@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' }, loginRes);
    const token = loginRes.body.accessToken;

    // Forged token must not bump tokenVersion
    const forgedRes = createMockRes();
    await logout({ body: { token: 'invalid.jwt.token' }, cookies: {}, headers: {} }, forgedRes);
    assert.equal(forgedRes.statusCode, 200);
    assert.equal(user.tokenVersion || 0, 0);

    // Valid beacon token in body invalidates session immediately on server
    const logoutRes = createMockRes();
    await logout({ body: { token }, cookies: {}, headers: {} }, logoutRes);
    assert.equal(logoutRes.statusCode, 200);
    assert.equal(user.tokenVersion, 1);

    // Replaying the revoked token must fail protect with TOKEN_REVOKED
    const replayRes = createMockRes();
    let replayNext = false;
    await protect({ headers: { authorization: `Bearer ${token}` } }, replayRes, () => {
      replayNext = true;
    });
    assert.equal(replayNext, false);
    assert.equal(replayRes.statusCode, 401);
    assert.equal(replayRes.body.code, 'TOKEN_REVOKED');
  } finally {
    store.restore();
  }
});

test('Logout and logoutAll revoke sessions and clear legacy cookies', async () => {
  const store = setupInMemoryAuthModels();
  try {
    const regRes = createMockRes();
    await register(
      { body: { name: 'Eve', email: 'eve@example.com', password: 'password123' }, headers: {}, ip: '1.2.3.4' },
      regRes
    );
    assert.equal(regRes.statusCode, 201);
    assert.equal(Object.keys(regRes.cookies).length, 0);
    const user = [...store.users.values()][0];
    const token = regRes.body.accessToken;

    const logoutAllRes = createMockRes();
    await logoutAll({ user, cookies: {}, headers: {} }, logoutAllRes);
    assert.equal(logoutAllRes.statusCode, 200);
    assert.equal(user.tokenVersion, 1);

    const replayRes = createMockRes();
    let nextCalled = false;
    await protect({ headers: { authorization: `Bearer ${token}` } }, replayRes, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(replayRes.statusCode, 401);
  } finally {
    store.restore();
  }
});
