import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';
process.env.ALLOW_MOCK_PAYMENTS = 'true';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_post_scan_webhook_secret';

import Booking from '../src/models/Booking.js';
import Property from '../src/models/Property.js';
import User from '../src/models/User.js';
import RefreshToken from '../src/models/RefreshToken.js';
import PaymentWebhookLog from '../src/models/PaymentWebhookLog.js';
import { initiateRazorpayRefund } from '../src/services/paymentService.js';
import { handleRazorpayWebhook, getPaymentStatus } from '../src/controllers/paymentController.js';
import { refreshSession, hashRefreshToken, REFRESH_COOKIE_NAME } from '../src/controllers/authController.js';
import { chatWithNexis } from '../src/controllers/aiController.js';
import { createBooking } from '../src/controllers/bookingController.js';
import { createProperty } from '../src/controllers/propertyController.js';
import { buildPropertyQuery } from '../src/services/propertyService.js';
import worker from '../../deploy/worker.js';

const createMockRes = () => {
  const cookies = {};
  const clearedCookies = [];
  let statusCode = 200;
  let body = null;
  return {
    status(c) { statusCode = c; return this; },
    json(b) { body = b; return this; },
    cookie(n, v, o) { cookies[n] = { v, o }; return this; },
    clearCookie(n) { clearedCookies.push(n); return this; },
    get statusCode() { return statusCode; },
    get body() { return body; },
    get cookies() { return cookies; },
    get clearedCookies() { return clearedCookies; }
  };
};

test('initiateRazorpayRefund is idempotent when refundId already exists', async () => {
  const pendingBooking = {
    _id: new mongoose.Types.ObjectId(),
    pricing: { totalAmount: 2000 },
    payment: { razorpayPaymentId: 'pay_mock_123', refundId: 'rfnd_existing_1', refundAmount: 2000, status: 'refund_pending' }
  };
  const r1 = await initiateRazorpayRefund(pendingBooking, { amount: 2000 });
  assert.equal(r1.alreadyInitiated, true);
  assert.equal(r1.refundId, 'rfnd_existing_1');

  const doneBooking = {
    _id: new mongoose.Types.ObjectId(),
    pricing: { totalAmount: 2000 },
    payment: { razorpayPaymentId: 'pay_mock_123', refundId: 'rfnd_done_1', refundAmount: 2000, status: 'refunded' }
  };
  const r2 = await initiateRazorpayRefund(doneBooking, { amount: 2000 });
  assert.equal(r2.alreadyRefunded, true);
  assert.equal(r2.refundId, 'rfnd_done_1');
});

test('Webhook validates order.paid amount, preserves refundAmount on null & rejected status, and getPaymentStatus hides internal fields', async () => {
  const bookingId = new mongoose.Types.ObjectId();
  const guestId = new mongoose.Types.ObjectId();
  const origFindById = Booking.findById;
  const origLogFindOne = PaymentWebhookLog.findOne;
  const origLogSave = PaymentWebhookLog.prototype.save;
  PaymentWebhookLog.findOne = async () => null;
  PaymentWebhookLog.prototype.save = async function () { return this; };

  const sign = (payload) => {
    const rawBody = Buffer.from(JSON.stringify(payload));
    const sig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
    return { rawBody, sig };
  };

  try {
    const bk1 = {
      _id: bookingId,
      status: 'pending',
      pricing: { totalAmount: 5000 },
      payment: { status: 'pending', razorpayOrderId: 'order_zero_1' },
      save: async function () { return this; }
    };
    Booking.findById = async () => bk1;

    const pZero = {
      id: 'evt_order_zero',
      event: 'order.paid',
      payload: { order: { entity: { id: 'order_zero_1', currency: 'INR', amount_paid: 0, notes: { bookingId: bookingId.toString() } } } }
    };
    const s1 = sign(pZero);
    const r1 = createMockRes();
    await handleRazorpayWebhook({ headers: { 'x-razorpay-signature': s1.sig }, body: pZero, rawBody: s1.rawBody }, r1);
    assert.equal(r1.statusCode, 400);

    const bkRej = {
      _id: bookingId,
      status: 'rejected',
      pricing: { totalAmount: 5000 },
      payment: { status: 'refund_pending', refundAmount: 5000, razorpaySignature: 'secret_sig', idempotencyKey: 'idem_1' },
      save: async function () { return this; }
    };
    Booking.findById = async () => bkRej;

    const pNullRef = {
      id: 'evt_ref_null',
      event: 'refund.processed',
      payload: { refund: { entity: { id: 'rfnd_9', amount: null } }, payment: { entity: { notes: { bookingId: bookingId.toString() } } } }
    };
    const s2 = sign(pNullRef);
    const r2 = createMockRes();
    await handleRazorpayWebhook({ headers: { 'x-razorpay-signature': s2.sig }, body: pNullRef, rawBody: s2.rawBody }, r2);
    assert.equal(r2.statusCode, 200);
    assert.equal(bkRej.payment.refundAmount, 5000);
    assert.equal(bkRej.status, 'rejected');

    bkRej.guest = guestId;
    const statusRes = createMockRes();
    await getPaymentStatus({ params: { bookingId: bookingId.toString() }, user: { _id: guestId, role: 'guest' } }, statusRes);
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.body.payment.razorpaySignature, undefined);
    assert.equal(statusRes.body.payment.idempotencyKey, undefined);
  } finally {
    Booking.findById = origFindById;
    PaymentWebhookLog.findOne = origLogFindOne;
    PaymentWebhookLog.prototype.save = origLogSave;
  }
});

test('refreshSession allows same-client concurrent grace (409) without revoking family, while blocking different-IP replay', async () => {
  const origFindOneAndUpdate = RefreshToken.findOneAndUpdate;
  const origFindOne = RefreshToken.findOne;
  const origUpdateMany = RefreshToken.updateMany;

  const raw = 'same-client-raw-token';
  const hash = hashRefreshToken(raw);
  let familyRevoked = false;
  const rotatedDoc = {
    user: new mongoose.Types.ObjectId(),
    tokenHash: hash,
    familyId: 'fam-1',
    createdByIp: '203.0.113.10',
    userAgent: 'TestBrowser/1.0',
    revokedAt: new Date(Date.now() - 1000),
    revokedReason: 'rotated'
  };

  RefreshToken.findOneAndUpdate = async () => null;
  RefreshToken.findOne = async () => rotatedDoc;
  RefreshToken.updateMany = async () => { familyRevoked = true; return { modifiedCount: 1 }; };

  try {
    const sameClientRes = createMockRes();
    await refreshSession(
      { cookies: { [REFRESH_COOKIE_NAME]: raw }, headers: { 'user-agent': 'TestBrowser/1.0' }, ip: '203.0.113.10' },
      sameClientRes
    );
    assert.equal(sameClientRes.statusCode, 409);
    assert.equal(sameClientRes.body.code, 'REFRESH_IN_PROGRESS');
    assert.equal(sameClientRes.clearedCookies.length, 0);
    assert.equal(familyRevoked, false);

    const attackerRes = createMockRes();
    await refreshSession(
      { cookies: { [REFRESH_COOKIE_NAME]: raw }, headers: { 'user-agent': 'EvilBot/9.0' }, ip: '198.51.100.99' },
      attackerRes
    );
    assert.equal(attackerRes.statusCode, 401);
    assert.equal(attackerRes.body.code, 'REFRESH_TOKEN_REUSED');
    assert.equal(familyRevoked, true);
  } finally {
    RefreshToken.findOneAndUpdate = origFindOneAndUpdate;
    RefreshToken.findOne = origFindOne;
    RefreshToken.updateMany = origUpdateMany;
  }
});

test('AI chat rejects non-string message and filters approved properties; booking guests and property filters reject bad inputs', async () => {
  const origFind = Property.find;
  const origFindById = Property.findById;
  let capturedAiFilter = null;

  Property.find = (q) => {
    capturedAiFilter = q;
    return { limit() { return this; }, select: async () => [] };
  };
  Property.findById = async () => ({
    _id: new mongoose.Types.ObjectId(),
    isAvailable: true,
    approvalStatus: 'approved',
    maxGuests: 4,
    price: 2000
  });

  try {
    const badAi = createMockRes();
    await chatWithNexis({ body: { message: 123 } }, badAi);
    assert.equal(badAi.statusCode, 400);

    const okAi = createMockRes();
    await chatWithNexis({ body: { message: 'villa in goa' } }, okAi);
    assert.equal(okAi.statusCode, 200);
    assert.ok(Array.isArray(capturedAiFilter.$or));

    for (const badGuests of [
      { adults: '2', children: 1 },
      { adults: Infinity, children: -Infinity },
      { adults: 100, children: -99 },
      { adults: 1.5 }
    ]) {
      const r = createMockRes();
      await createBooking(
        {
          body: {
            propertyId: new mongoose.Types.ObjectId().toString(),
            checkIn: '2028-02-10',
            checkOut: '2028-02-12',
            guests: badGuests
          },
          user: { _id: new mongoose.Types.ObjectId() }
        },
        r
      );
      assert.equal(r.statusCode, 400, `Expected 400 for guests ${JSON.stringify(badGuests)}`);
    }

    const propQuery = buildPropertyQuery({ minPrice: 'abc', bedrooms: 'xyz', lat: '999', lng: '0' });
    assert.equal(propQuery.price, undefined);
    assert.equal(propQuery.bedrooms, undefined);
    assert.equal(propQuery['location.geo'], undefined);

    const badCoordRes = createMockRes();
    await createProperty(
      {
        body: { title: 'X', description: 'Y', address: 'A', city: 'C', state: 'S', price: 1000, propertyType: 'villa', lat: '999', lng: '73' },
        user: { _id: new mongoose.Types.ObjectId(), role: 'admin' },
        files: []
      },
      badCoordRes
    );
    assert.equal(badCoordRes.statusCode, 400);
  } finally {
    Property.find = origFind;
    Property.findById = origFindById;
  }
});

test('Worker edge cache strips CORS headers before caching and never marks 404 assets immutable', async () => {
  const origFetch = global.fetch;
  const origCaches = global.caches;
  const store = new Map();

  global.caches = {
    default: {
      match: async (req) => store.get(typeof req === 'string' ? req : req.url)?.clone(),
      put: async (req, res) => store.set(typeof req === 'string' ? req : req.url, res.clone())
    }
  };

  try {
    global.fetch = async () => new Response(JSON.stringify({ success: true, properties: [] }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': 'https://homexa.subratadev.workers.dev',
        'Access-Control-Allow-Credentials': 'true',
        'Content-Encoding': 'br'
      }
    });

    const env = {
      BACKEND_URL: 'https://backend.example',
      ASSETS: { fetch: async () => new Response('missing', { status: 404, headers: { 'Content-Type': 'text/plain' } }) }
    };

    const r1 = await worker.fetch(
      new Request('https://homexa.subratadev.workers.dev/api/properties?limit=4', {
        headers: { Origin: 'https://homexa.subratadev.workers.dev' }
      }),
      env
    );
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('Access-Control-Allow-Origin'), 'https://homexa.subratadev.workers.dev');

    const r2 = await worker.fetch(
      new Request('https://homexa.subratadev.workers.dev/api/properties?limit=4', {
        headers: { Origin: 'https://evil.example' }
      }),
      env
    );
    assert.equal(r2.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(r2.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(r2.headers.get('Access-Control-Allow-Credentials'), null);
    assert.equal(r2.headers.get('Content-Encoding'), null);

    const missingAsset = await worker.fetch(
      new Request('https://homexa.subratadev.workers.dev/assets/missing-AbCdEf12.js'),
      env
    );
    assert.equal(missingAsset.status, 404);
    assert.equal(missingAsset.headers.get('Cache-Control'), 'no-store');
  } finally {
    global.fetch = origFetch;
    if (origCaches === undefined) delete global.caches;
    else global.caches = origCaches;
  }
});

test('Duplicate active booking returns 409 Already booked and Booking schema defines unique partial index', async () => {
  const uniqueActiveIndex = Booking.schema.indexes().find(
    ([fields, opts]) => fields.guest === 1 && fields.property === 1 && opts?.unique === true
  );
  assert.ok(uniqueActiveIndex, 'Expected unique partial index on { guest: 1, property: 1 }');
  assert.deepEqual(uniqueActiveIndex[1].partialFilterExpression, { status: { $in: ['pending', 'confirmed'] } });

  const origFindById = Property.findById;
  const origUpdateMany = Booking.updateMany;
  const origFindOne = Booking.findOne;
  const origFind = Booking.find;
  const origCreate = Booking.create;

  const propertyId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const hostId = new mongoose.Types.ObjectId();

  Property.findById = async () => ({
    _id: propertyId,
    host: hostId,
    isAvailable: true,
    approvalStatus: 'approved',
    maxGuests: 4,
    price: 2500,
    priceUnit: 'night'
  });
  Booking.updateMany = async () => ({ modifiedCount: 0 });
  Booking.find = async () => [];

  try {
    // Case 1: existing active booking detected before create -> 409 Already booked
    Booking.findOne = async (query) => {
      assert.equal(String(query.property), String(propertyId));
      assert.equal(String(query.guest), String(userId));
      assert.deepEqual(query.status, { $in: ['pending', 'confirmed'] });
      return { _id: new mongoose.Types.ObjectId(), status: 'confirmed' };
    };
    const dupRes = createMockRes();
    await createBooking(
      {
        body: { propertyId: propertyId.toString(), checkIn: '2028-04-10', checkOut: '2028-04-12', guests: { adults: 2 } },
        user: { _id: userId }
      },
      dupRes
    );
    assert.equal(dupRes.statusCode, 409);
    assert.equal(dupRes.body.message, 'Already booked');

    // Case 2: race condition triggers MongoDB E11000 -> 409 Already booked
    Booking.findOne = async () => null;
    Booking.create = async () => {
      const err = new Error('duplicate key');
      err.code = 11000;
      throw err;
    };
    const raceRes = createMockRes();
    await createBooking(
      {
        body: { propertyId: propertyId.toString(), checkIn: '2028-04-10', checkOut: '2028-04-12', guests: { adults: 2 } },
        user: { _id: userId }
      },
      raceRes
    );
    assert.equal(raceRes.statusCode, 409);
    assert.equal(raceRes.body.message, 'Already booked');
  } finally {
    Property.findById = origFindById;
    Booking.updateMany = origUpdateMany;
    Booking.findOne = origFindOne;
    Booking.find = origFind;
    Booking.create = origCreate;
  }
});
