import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';
process.env.ALLOW_MOCK_PAYMENTS = 'true';

import User from '../src/models/User.js';
import Booking from '../src/models/Booking.js';
import RefreshToken from '../src/models/RefreshToken.js';
import PaymentWebhookLog from '../src/models/PaymentWebhookLog.js';
import ContactMessage from '../src/models/ContactMessage.js';
import contactRoutes from '../src/routes/contactRoutes.js';
import authRoutes from '../src/routes/authRoutes.js';
import { contactLimiter, passwordLimiter, refreshLimiter } from '../src/middleware/rateLimiter.js';
import { protect, optionalAuth, generateAccessToken } from '../src/middleware/auth.js';
import { validateLoginPayload } from '../src/validators/authValidator.js';
import { submitContactMessage } from '../src/controllers/contactController.js';
import { logoutAll, changePassword } from '../src/controllers/authController.js';
import { toggleBlockUser, updateUserRole } from '../src/controllers/adminController.js';
import { handleRazorpayWebhook, getWebhookAuditLogs } from '../src/controllers/paymentController.js';
import { getSiteUrl } from '../src/utils/seo.js';

const createMockRes = () => {
  let statusCode = 200;
  let body = null;
  return {
    status(c) {
      statusCode = c;
      return this;
    },
    json(b) {
      body = b;
      return this;
    },
    clearCookie() {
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

const routeHasMiddleware = (router, pathStr, method, mw) => {
  const layer = router.stack.find((l) => l.route && l.route.path === pathStr && l.route.methods[method]);
  return Boolean(layer && layer.route.stack.some((s) => s.handle === mw));
};

test('Rate limiters protect contact, password, and refresh endpoints and login rejects non-string inputs', () => {
  assert.equal(routeHasMiddleware(contactRoutes, '/', 'post', contactLimiter), true);
  assert.equal(routeHasMiddleware(authRoutes, '/password', 'put', passwordLimiter), true);
  assert.equal(routeHasMiddleware(authRoutes, '/refresh', 'post', refreshLimiter), true);

  assert.equal(validateLoginPayload({ email: { $ne: '' }, password: 'secret' }).valid, false);
  assert.equal(validateLoginPayload({ email: 'a@b.com', password: { $ne: '' } }).valid, false);
  assert.equal(validateLoginPayload({ email: '   ', password: 'secret' }).valid, false);
  assert.equal(validateLoginPayload({ email: 'a@b.com', password: ['x'] }).valid, false);
  assert.equal(validateLoginPayload({ email: 'a@b.com', password: 'secret' }).valid, true);
});

test('submitContactMessage drops honeypot submissions silently without creating DB tickets', async () => {
  const origCreate = ContactMessage.create;
  let created = false;
  ContactMessage.create = async () => {
    created = true;
    return { _id: new mongoose.Types.ObjectId() };
  };
  try {
    const res = createMockRes();
    await submitContactMessage(
      {
        body: {
          name: 'Bot',
          email: 'victim@example.com',
          subject: 'Spam',
          message: 'Buy something right now please!',
          website: 'https://spam.example'
        }
      },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(created, false);
  } finally {
    ContactMessage.create = origCreate;
  }
});

test('protect and optionalAuth enforce tokenVersion revocation and optionalAuth rejects blocked users', async () => {
  const origFindById = User.findById;
  const userId = new mongoose.Types.ObjectId();
  let mockUser = { _id: userId, isBlocked: false, tokenVersion: 2 };
  User.findById = () => ({ select: async () => mockUser });

  try {
    const staleToken = generateAccessToken(userId, 1);
    const freshToken = generateAccessToken(userId, 2);

    const protectStale = createMockRes();
    let passed = false;
    await protect({ headers: { authorization: `Bearer ${staleToken}` } }, protectStale, () => { passed = true; });
    assert.equal(passed, false);
    assert.equal(protectStale.statusCode, 401);
    assert.equal(protectStale.body.code, 'TOKEN_REVOKED');

    const protectFresh = createMockRes();
    await protect({ headers: { authorization: `Bearer ${freshToken}` } }, protectFresh, () => { passed = true; });
    assert.equal(passed, true);

    const optReqStale = { headers: { authorization: `Bearer ${staleToken}` } };
    await optionalAuth(optReqStale, createMockRes(), () => {});
    assert.equal(optReqStale.user, undefined);

    mockUser = { _id: userId, isBlocked: true, tokenVersion: 2 };
    const optReqBlocked = { headers: { authorization: `Bearer ${freshToken}` } };
    await optionalAuth(optReqBlocked, createMockRes(), () => {});
    assert.equal(optReqBlocked.user, undefined);

    mockUser = { _id: userId, isBlocked: false, tokenVersion: 2 };
    const optReqFresh = { headers: { authorization: `Bearer ${freshToken}` } };
    await optionalAuth(optReqFresh, createMockRes(), () => {});
    assert.equal(String(optReqFresh.user?._id), String(userId));
  } finally {
    User.findById = origFindById;
  }
});

test('logoutAll, changePassword, toggleBlockUser, and admin demotion bump tokenVersion', async () => {
  const origFindById = User.findById;
  const origUpdateOne = User.updateOne;
  const origRefreshUpdateMany = RefreshToken.updateMany;

  const userId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  let incCount = 0;
  let refreshRevokes = 0;

  const targetUser = {
    _id: userId,
    role: 'admin',
    isHost: true,
    isBlocked: false,
    tokenVersion: 3,
    password: 'hashed_old_password',
    comparePassword: async (pw) => pw === 'oldpass123',
    save: async function () { return this; }
  };

  User.updateOne = async (filter, update) => {
    incCount += Number(update?.$inc?.tokenVersion || 0);
    return { modifiedCount: 1 };
  };
  User.findById = () => ({ select: async () => targetUser });
  RefreshToken.updateMany = async () => {
    refreshRevokes += 1;
    return { modifiedCount: 1 };
  };

  try {
    const outRes = createMockRes();
    await logoutAll({ user: { _id: userId }, headers: {} }, outRes);
    assert.equal(outRes.statusCode, 200);
    assert.equal(incCount, 1);

    const pwRes = createMockRes();
    await changePassword(
      {
        user: { _id: userId },
        cookies: {},
        body: { currentPassword: 'oldpass123', newPassword: 'newpassword123', confirmPassword: 'newpassword123' }
      },
      pwRes
    );
    assert.equal(pwRes.statusCode, 200);
    assert.equal(targetUser.tokenVersion, 4);
    const decoded = jwt.verify(pwRes.body.accessToken, process.env.JWT_SECRET);
    assert.equal(decoded.tv, 4);

    const blkRes = createMockRes();
    await toggleBlockUser(
      { params: { id: userId.toString() }, body: { isBlocked: true }, user: { _id: adminId } },
      blkRes
    );
    assert.equal(blkRes.statusCode, 200);
    assert.equal(targetUser.tokenVersion, 5);

    const demRes = createMockRes();
    await updateUserRole(
      { params: { id: userId.toString() }, body: { role: 'guest' }, user: { _id: adminId } },
      demRes
    );
    assert.equal(demRes.statusCode, 200);
    assert.equal(targetUser.tokenVersion, 6);
    assert.ok(refreshRevokes >= 4);
  } finally {
    User.findById = origFindById;
    User.updateOne = origUpdateOne;
    RefreshToken.updateMany = origRefreshUpdateMany;
  }
});

test('Webhook refuses hardcoded fallback secret and redacts payload for non-admin audit log callers', async () => {
  const prevSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const origBookingFindById = Booking.findById;
  const origLogFind = PaymentWebhookLog.find;

  try {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
    const forgedSig = crypto.createHmac('sha256', 'homexa_dev_secret').update(rawBody).digest('hex');

    const whRes = createMockRes();
    await handleRazorpayWebhook(
      { headers: { 'x-razorpay-signature': forgedSig }, body: { event: 'payment.captured' }, rawBody },
      whRes
    );
    assert.equal(whRes.statusCode, 500);

    const guestId = new mongoose.Types.ObjectId();
    const hostId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();
    Booking.findById = async () => ({ _id: bookingId, guest: guestId, host: hostId });

    let capturedSelect = null;
    PaymentWebhookLog.find = () => ({
      select(fields) { capturedSelect = fields; return this; },
      sort() { return this; },
      limit: async () => [{ eventId: 'evt_1', status: 'processed' }]
    });

    const guestRes = createMockRes();
    await getWebhookAuditLogs(
      { params: { bookingId: bookingId.toString() }, user: { _id: guestId, role: 'guest' } },
      guestRes
    );
    assert.equal(guestRes.statusCode, 200);
    assert.ok(capturedSelect);
    assert.equal(/\bpayload\b/.test(capturedSelect), false);

    capturedSelect = null;
    const adminRes = createMockRes();
    await getWebhookAuditLogs(
      { params: { bookingId: bookingId.toString() }, user: { _id: new mongoose.Types.ObjectId(), role: 'admin' } },
      adminRes
    );
    assert.equal(adminRes.statusCode, 200);
    assert.equal(capturedSelect, null);
  } finally {
    if (prevSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevSecret;
    Booking.findById = origBookingFindById;
    PaymentWebhookLog.find = origLogFind;
  }
});

test('getSiteUrl only trusts allowlisted X-Forwarded-Host from authenticated Worker proxy', () => {
  const prevFrontend = process.env.FRONTEND_URL;
  const prevSecret = process.env.PROXY_SECRET;
  const prevAllowed = process.env.ALLOWED_ORIGINS;

  process.env.FRONTEND_URL = 'https://homexa.pages.dev';
  process.env.PROXY_SECRET = 'worker-secret-xyz';
  process.env.ALLOWED_ORIGINS = 'https://custom.homexa.in';

  const makeReq = (headers = {}) => ({
    protocol: 'https',
    headers,
    get(name) {
      return headers[String(name).toLowerCase()];
    }
  });

  try {
    // Untrusted proxy (missing secret) cannot override host
    assert.equal(
      getSiteUrl(makeReq({ 'x-forwarded-host': 'homexa.subratadev.workers.dev', 'x-forwarded-proto': 'https' })),
      'https://homexa.pages.dev'
    );

    // Trusted proxy cannot inject unallowlisted evil host
    assert.equal(
      getSiteUrl(
        makeReq({
          'x-forwarded-host': 'evil.example',
          'x-forwarded-proto': 'javascript',
          'x-homexa-proxy-secret': 'worker-secret-xyz'
        })
      ),
      'https://homexa.pages.dev'
    );

    // Trusted proxy with allowlisted custom domain succeeds cleanly
    assert.equal(
      getSiteUrl(
        makeReq({
          'x-forwarded-host': 'custom.homexa.in',
          'x-forwarded-proto': 'https',
          'x-homexa-proxy-secret': 'worker-secret-xyz'
        })
      ),
      'https://custom.homexa.in'
    );
  } finally {
    if (prevFrontend === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prevFrontend;
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
    if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevAllowed;
  }
});
