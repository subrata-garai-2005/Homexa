import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';

import app from '../server.js';
import User from '../src/models/User.js';
import RefreshToken from '../src/models/RefreshToken.js';
import {
  getProfile,
  updateProfile,
  changePassword,
  hashRefreshToken,
  REFRESH_COOKIE_NAME
} from '../src/controllers/authController.js';
import { protect } from '../src/middleware/auth.js';
import { validateRegisterPayload } from '../src/validators/authValidator.js';

const invokeExpress = (expressApp, { method = 'GET', url = '/', headers = {}, body = undefined } = {}) => {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { host: 'localhost:5000', ...headers };
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;
    if (body !== undefined) {
      req.body = body;
      req._body = true;
    }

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
      let json = null;
      try {
        json = JSON.parse(raw);
      } catch {}
      resolve({ status: res.statusCode, headers: resHeaders, text: raw, json });
    };

    expressApp.handle(req, res, () => {
      res.statusCode = 404;
      res.end(JSON.stringify({ success: false, message: 'Not Found' }));
    });
  });
};

const createMockRes = () => {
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
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    }
  };
};

const setupMockUser = (initial = {}) => {
  const userDoc = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Asha Rao',
    email: 'asha@example.com',
    password: 'hashed_current_password',
    avatar: '',
    role: 'host',
    isHost: true,
    phone: '9145632198',
    bio: 'Coastal villa host',
    notificationPrefs: {
      emailBookings: true,
      securityAlerts: true,
      marketing: false
    },
    theme: 'dark',
    wishlist: [],
    createdAt: new Date('2026-01-15T00:00:00Z'),
    savedCount: 0,
    async comparePassword(candidate) {
      return candidate === 'oldpass123';
    },
    async save() {
      this.savedCount += 1;
      return this;
    }
  };
  Object.assign(userDoc, initial);

  const origFindById = User.findById;
  User.findById = (id) => {
    const matched = String(id) === String(userDoc._id) ? userDoc : null;
    const query = {
      select() { return query; },
      populate() { return query; },
      then(resolve, reject) {
        return Promise.resolve(matched).then(resolve, reject);
      }
    };
    return query;
  };

  return {
    userDoc,
    restore() {
      User.findById = origFindById;
    }
  };
};

test('getProfile requires authentication via protect middleware', async () => {
  const res = createMockRes();
  let nextCalled = false;
  await protect({ headers: {} }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('getProfile returns authenticated user data without password hash', async () => {
  const { userDoc, restore } = setupMockUser();
  try {
    const res = createMockRes();
    await getProfile({ user: { _id: userDoc._id } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.user.name, 'Asha Rao');
    assert.equal(res.body.user.email, 'asha@example.com');
    assert.equal(res.body.user.phone, '9145632198');
    assert.equal(res.body.user.theme, 'dark');
    assert.equal(res.body.user.password, undefined);
  } finally {
    restore();
  }
});

test('updateProfile saves valid trimmed profile fields and ignores ID/role/email tampering', async () => {
  const { userDoc, restore } = setupMockUser();
  const originalId = userDoc._id;
  try {
    const res = createMockRes();
    await updateProfile({
      user: { _id: userDoc._id },
      body: {
        _id: new mongoose.Types.ObjectId().toString(),
        id: 'spoofed-id',
        role: 'admin',
        isHost: false,
        email: 'hacker@evil.com',
        password: 'hacked',
        name: '  Priya Menon  ',
        phone: '9876543210',
        bio: '  Hosting heritage stays in Kerala.  ',
        avatar: 'https://example.com/avatar.jpg',
        theme: 'light',
        notificationPrefs: { emailBookings: false, marketing: true }
      }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(userDoc.savedCount, 1);
    assert.equal(String(userDoc._id), String(originalId));
    assert.equal(userDoc.role, 'host');
    assert.equal(userDoc.isHost, true);
    assert.equal(userDoc.email, 'asha@example.com');
    assert.equal(userDoc.password, 'hashed_current_password');
    assert.equal(userDoc.name, 'Priya Menon');
    assert.equal(userDoc.phone, '9876543210');
    assert.equal(userDoc.bio, 'Hosting heritage stays in Kerala.');
    assert.equal(userDoc.avatar, 'https://example.com/avatar.jpg');
    assert.equal(userDoc.theme, 'light');
    assert.deepEqual(userDoc.notificationPrefs, {
      emailBookings: false,
      securityAlerts: true,
      marketing: true
    });
    assert.equal(res.body.user.password, undefined);
  } finally {
    restore();
  }
});

test('updateProfile strictly enforces exact 10-digit phone numbers', async () => {
  const { userDoc, restore } = setupMockUser();
  const invalidPhones = [
    '',
    '914563219',
    '91456321987',
    '91456abc98',
    '+919145632198',
    '91456 32198',
    '91456-32198',
    9145632198
  ];

  try {
    for (const badPhone of invalidPhones) {
      const res = createMockRes();
      await updateProfile({ user: { _id: userDoc._id }, body: { phone: badPhone } }, res);
      assert.equal(res.statusCode, 400, `Expected 400 for phone ${JSON.stringify(badPhone)}`);
      assert.equal(res.body.success, false);
      assert.ok(res.body.errors?.phone);
    }
    assert.equal(userDoc.savedCount, 0);

    const validRes = createMockRes();
    await updateProfile({ user: { _id: userDoc._id }, body: { phone: '9145632198' } }, validRes);
    assert.equal(validRes.statusCode, 200);
    assert.equal(userDoc.phone, '9145632198');
  } finally {
    restore();
  }
});

test('updateProfile validates name, bio, avatar URL, theme, and notificationPrefs', async () => {
  const { userDoc, restore } = setupMockUser();
  const invalidPayloads = [
    { name: '' },
    { name: '   ' },
    { name: 'A' },
    { name: 'x'.repeat(51) },
    { bio: 'b'.repeat(501) },
    { avatar: 'javascript:alert(1)' },
    { avatar: 'https://' },
    { avatar: 'not-a-url' },
    { avatar: 'ftp://example.com/img.png' },
    { theme: 'neon' },
    { notificationPrefs: { emailBookings: 'false' } }
  ];

  try {
    for (const body of invalidPayloads) {
      const res = createMockRes();
      await updateProfile({ user: { _id: userDoc._id }, body }, res);
      assert.equal(res.statusCode, 400, `Expected 400 for payload ${JSON.stringify(body)}`);
      assert.equal(res.body.success, false);
    }
    assert.equal(userDoc.savedCount, 0);
  } finally {
    restore();
  }
});

test('updateProfile partial update does not overwrite omitted fields', async () => {
  const { userDoc, restore } = setupMockUser();
  try {
    const res = createMockRes();
    await updateProfile({
      user: { _id: userDoc._id },
      body: { notificationPrefs: { marketing: true }, theme: 'light' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(userDoc.name, 'Asha Rao');
    assert.equal(userDoc.phone, '9145632198');
    assert.equal(userDoc.bio, 'Coastal villa host');
    assert.equal(userDoc.notificationPrefs.emailBookings, true);
    assert.equal(userDoc.notificationPrefs.securityAlerts, true);
    assert.equal(userDoc.notificationPrefs.marketing, true);
    assert.equal(userDoc.theme, 'light');
  } finally {
    restore();
  }
});

test('changePassword validates confirmPassword, rejects wrong current password, and revokes other sessions', async () => {
  const { userDoc, restore } = setupMockUser();
  const origUpdateMany = RefreshToken.updateMany;
  let revokeFilter = null;
  RefreshToken.updateMany = async (filter) => {
    revokeFilter = filter;
    return { modifiedCount: 1 };
  };

  try {
    const mismatchRes = createMockRes();
    await changePassword({
      user: { _id: userDoc._id },
      body: { currentPassword: 'oldpass123', newPassword: 'newpassword1', confirmPassword: 'differentpassword' }
    }, mismatchRes);
    assert.equal(mismatchRes.statusCode, 400);

    const shortRes = createMockRes();
    await changePassword({
      user: { _id: userDoc._id },
      body: { currentPassword: 'oldpass123', newPassword: '123', confirmPassword: '123' }
    }, shortRes);
    assert.equal(shortRes.statusCode, 400);

    const sameRes = createMockRes();
    await changePassword({
      user: { _id: userDoc._id },
      body: { currentPassword: 'oldpass123', newPassword: 'oldpass123', confirmPassword: 'oldpass123' }
    }, sameRes);
    assert.equal(sameRes.statusCode, 400);

    const wrongCurrentRes = createMockRes();
    await changePassword({
      user: { _id: userDoc._id },
      body: { currentPassword: 'wrongpassword', newPassword: 'newpassword1', confirmPassword: 'newpassword1' }
    }, wrongCurrentRes);
    assert.equal(wrongCurrentRes.statusCode, 401);

    const currentToken = 'active-refresh-cookie-value';
    const okRes = createMockRes();
    await changePassword({
      user: { _id: userDoc._id },
      cookies: { [REFRESH_COOKIE_NAME]: currentToken },
      body: { currentPassword: 'oldpass123', newPassword: 'newpassword1', confirmPassword: 'newpassword1' }
    }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.password, undefined);
    assert.equal(userDoc.savedCount, 1);
    assert.equal(userDoc.password, 'newpassword1');
    assert.equal(revokeFilter.tokenHash.$ne, hashRefreshToken(currentToken));
  } finally {
    RefreshToken.updateMany = origUpdateMany;
    restore();
  }
});

test('validateRegisterPayload allows empty phone and enforces 10 digits when phone is provided', () => {
  assert.equal(
    validateRegisterPayload({ name: 'Asha', email: 'asha@example.com', password: 'password123', phone: '' }).valid,
    true
  );
  assert.equal(
    validateRegisterPayload({ name: 'Asha', email: 'asha@example.com', password: 'password123', phone: '9145632198' }).valid,
    true
  );
  assert.equal(
    validateRegisterPayload({ name: 'Asha', email: 'asha@example.com', password: 'password123', phone: '+919145632198' }).valid,
    false
  );
});

test('Express routes /api/auth/profile and /api/auth/password enforce JWT auth, validation, and updates end-to-end', async () => {
  const { userDoc, restore } = setupMockUser();
  const origUpdateMany = RefreshToken.updateMany;
  RefreshToken.updateMany = async () => ({ modifiedCount: 0 });
  const token = jwt.sign({ id: userDoc._id, type: 'access' }, process.env.JWT_SECRET, { expiresIn: '15m' });

  try {
    const unauth = await invokeExpress(app, { method: 'GET', url: '/api/auth/profile' });
    assert.equal(unauth.status, 401);

    const fetched = await invokeExpress(app, {
      method: 'GET',
      url: '/api/auth/profile',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.json.user.email, 'asha@example.com');
    assert.equal(fetched.json.user.password, undefined);

    const badPhone = await invokeExpress(app, {
      method: 'PUT',
      url: '/api/auth/profile',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: { phone: '914563219' }
    });
    assert.equal(badPhone.status, 400);
    assert.equal(badPhone.json.success, false);

    const saved = await invokeExpress(app, {
      method: 'PUT',
      url: '/api/auth/profile',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: { name: '  Meera Nair  ', phone: '9145632198', bio: 'Updated host bio', theme: 'light' }
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.user.name, 'Meera Nair');
    assert.equal(saved.json.user.phone, '9145632198');
    assert.equal(saved.json.user.theme, 'light');

    const pwSaved = await invokeExpress(app, {
      method: 'PUT',
      url: '/api/auth/password',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: { currentPassword: 'oldpass123', newPassword: 'newsecure99', confirmPassword: 'newsecure99' }
    });
    assert.equal(pwSaved.status, 200);
    assert.equal(pwSaved.json.success, true);
  } finally {
    RefreshToken.updateMany = origUpdateMany;
    restore();
  }
});
