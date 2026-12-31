import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';
process.env.ALLOW_MOCK_PAYMENTS = 'true';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_key';

import app from '../server.js';
import User from '../src/models/User.js';
import Property from '../src/models/Property.js';
import Booking from '../src/models/Booking.js';
import PaymentWebhookLog from '../src/models/PaymentWebhookLog.js';
import { getClientIp } from '../src/middleware/rateLimiter.js';
import { bootstrapAdmin } from '../src/utils/bootstrapAdmin.js';
import {
  createRazorpayOrder,
  verifyPayment,
  handleRazorpayWebhook
} from '../src/controllers/paymentController.js';
import { updateBookingStatus } from '../src/controllers/bookingController.js';
import { confirmBookingPayment } from '../src/services/paymentService.js';
import { calculatePricing } from '../src/services/bookingService.js';
import {
  validateAvailabilityDates,
  validateCreateBookingDates
} from '../src/validators/bookingValidator.js';
import {
  createPropertyReview,
  deletePropertyReview,
  toggleReviewHelpful
} from '../src/controllers/propertyController.js';
import { toggleWishlist, getWishlist } from '../src/controllers/authController.js';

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
    set() {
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

const invokeExpress = (expressApp, { method = 'GET', url = '/', headers = {} } = {}) => {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { host: 'localhost:5000', ...headers };
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;

    const resHeaders = {};
    const bodyChunks = [];
    const res = new EventEmitter();
    res.statusCode = 200;
    res.locals = {};
    res.setHeader = (k, v) => { resHeaders[k.toLowerCase()] = v; };
    res.getHeader = (k) => resHeaders[k.toLowerCase()];
    res.removeHeader = (k) => { delete resHeaders[k.toLowerCase()]; };
    res.getHeaders = () => ({ ...resHeaders });
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) resHeaders[k.toLowerCase()] = v;
    };
    res.write = (chunk) => {
      bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    let sent = false;
    Object.defineProperty(res, 'headersSent', { configurable: true, get: () => sent });
    res.end = (chunk) => {
      if (chunk) res.write(chunk);
      sent = true;
      res.emit('finish');
      resolve({ status: res.statusCode, headers: resHeaders, text: Buffer.concat(bodyChunks).toString('utf8') });
    };

    expressApp.handle(req, res, () => {
      res.statusCode = 404;
      res.end('Not Found');
    });
  });
};

test('getClientIp fails closed when PROXY_SECRET is unset or blank', () => {
  const prevSecret = process.env.PROXY_SECRET;
  try {
    delete process.env.PROXY_SECRET;
    assert.equal(
      getClientIp({
        headers: { 'x-homexa-client-ip': '127.0.0.1' },
        ip: '198.51.100.77'
      }),
      '198.51.100.77'
    );

    process.env.PROXY_SECRET = '   ';
    assert.equal(
      getClientIp({
        headers: { 'x-homexa-client-ip': '203.0.113.5', 'x-homexa-proxy-secret': '   ' },
        ip: '198.51.100.88'
      }),
      '198.51.100.88'
    );
  } finally {
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
  }
});

test('bootstrapAdmin refuses to promote or unblock existing account without forcePasswordSync', async () => {
  const origFindOne = User.findOne;
  let saved = false;
  const attackerUser = {
    email: 'owner@example.com',
    role: 'guest',
    isHost: false,
    isBlocked: false,
    hostVerified: false,
    password: 'attacker-password-hash',
    save: async () => { saved = true; }
  };
  User.findOne = () => ({ select: async () => attackerUser });

  try {
    const res1 = await bootstrapAdmin({
      env: { ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'StrongPassword@123' },
      forcePasswordSync: false
    });
    assert.equal(res1.status, 'skipped');
    assert.equal(res1.reason, 'existing_account_requires_password_sync');
    assert.equal(attackerUser.role, 'guest');
    assert.equal(saved, false);

    attackerUser.role = 'admin';
    attackerUser.isBlocked = true;
    const res2 = await bootstrapAdmin({
      env: { ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'StrongPassword@123' },
      forcePasswordSync: false
    });
    assert.equal(res2.status, 'skipped');
    assert.equal(attackerUser.isBlocked, true);
    assert.equal(saved, false);
  } finally {
    User.findOne = origFindOne;
  }
});

test('Rejected and unpaid completed bookings cannot be paid, verified, confirmed by webhook, or cancelled via updateBookingStatus', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const makeBooking = (status) => ({
    _id: bookingId,
    guest: guestId,
    host: new mongoose.Types.ObjectId(),
    property: { _id: new mongoose.Types.ObjectId(), title: 'Villa' },
    status,
    createdAt: new Date(),
    pricing: { totalAmount: 3500 },
    payment: { status: 'pending', razorpayOrderId: 'order_mock_rej_1' },
    save: async function () { return this; }
  });

  const origFindById = Booking.findById;
  const origLogFindOne = PaymentWebhookLog.findOne;
  const origLogSave = PaymentWebhookLog.prototype.save;
  PaymentWebhookLog.findOne = async () => null;
  PaymentWebhookLog.prototype.save = async function () { return this; };

  try {
    for (const status of ['rejected', 'completed']) {
      const booking = makeBooking(status);
      Booking.findById = () => ({ populate: async () => booking });

      const orderRes = createMockRes();
      await createRazorpayOrder(
        { body: { bookingId: bookingId.toString() }, headers: {}, user: { _id: guestId, role: 'guest' } },
        orderRes
      );
      assert.equal(orderRes.statusCode, 409);

      const verifyRes = createMockRes();
      await verifyPayment(
        {
          body: {
            bookingId: bookingId.toString(),
            razorpay_order_id: 'order_mock_rej_1',
            razorpay_payment_id: 'pay_mock_1',
            razorpay_signature: 'mock_signature'
          },
          user: { _id: guestId, role: 'guest' }
        },
        verifyRes
      );
      assert.equal(verifyRes.statusCode, 409);

      await assert.rejects(
        confirmBookingPayment(makeBooking(status), { razorpayPaymentId: 'pay_mock_late' }),
        (err) => err.statusCode === 409 && err.isConflict === true
      );

      const whBooking = makeBooking(status);
      Booking.findById = async () => whBooking;
      const payload = {
        id: `evt_rej_${status}`,
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_mock_wh_${status}`,
              order_id: 'order_mock_rej_1',
              amount: 350000,
              currency: 'INR',
              notes: { bookingId: bookingId.toString() }
            }
          }
        }
      };
      const rawBody = Buffer.from(JSON.stringify(payload));
      const sig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
      const whRes = createMockRes();
      await handleRazorpayWebhook({ headers: { 'x-razorpay-signature': sig }, body: payload, rawBody }, whRes);
      assert.equal(whRes.statusCode, 200);
      assert.equal(whBooking.status, status);
      assert.equal(whBooking.payment.status, 'refunded');
    }

    const rejected = makeBooking('rejected');
    Booking.findById = async () => rejected;
    const updRes = createMockRes();
    await updateBookingStatus(
      { params: { id: bookingId.toString() }, body: { status: 'cancelled' }, user: { _id: guestId, role: 'guest' } },
      updRes
    );
    assert.equal(updRes.statusCode, 400);
    assert.equal(rejected.status, 'rejected');
  } finally {
    Booking.findById = origFindById;
    PaymentWebhookLog.findOne = origLogFindOne;
    PaymentWebhookLog.prototype.save = origLogSave;
  }
});

test('Booking dates normalize both endpoints to UTC midnight and prevent timestamp skew pricing', () => {
  const skew = validateCreateBookingDates('2027-01-10T23:59:59Z', '2027-01-11T23:59:59Z');
  assert.equal(skew.valid, true);
  assert.equal(skew.start.toISOString(), '2027-01-10T00:00:00.000Z');
  assert.equal(skew.end.toISOString(), '2027-01-11T00:00:00.000Z');

  assert.equal(validateCreateBookingDates('2027-01-10T00:00:00Z', '2027-01-10T23:59:59Z').valid, false);
  assert.equal(validateCreateBookingDates('2027-02-31', '2027-03-02').valid, false);
  assert.equal(validateAvailabilityDates('2027-01-10T23:59:59Z', '2027-01-10T23:59:59Z').valid, false);

  const p1 = calculatePricing(2000, '2027-01-10T23:59:59Z', '2027-01-11T23:59:59Z');
  assert.equal(p1.nights, 1);
  assert.equal(p1.totalAmount, 2000);

  const p2 = calculatePricing(2000, '2027-01-10T00:00:00Z', '2027-01-12T23:59:59Z');
  assert.equal(p2.nights, 2);
  assert.equal(p2.totalAmount, 4000);
});

test('confirmBookingPayment serializes overlapping confirmations (mutex fallback and transaction write lock)', async () => {
  const propId = new mongoose.Types.ObjectId();
  const confirmedDocs = [];

  const origFindOne = Booking.findOne;
  Booking.findOne = async (query) => {
    await new Promise((r) => setTimeout(r, 15));
    return confirmedDocs.find(
      (d) =>
        String(d.property) === String(query.property) &&
        d.status === 'confirmed' &&
        String(d._id) !== String(query._id.$ne) &&
        d.checkIn < query.checkIn.$lt &&
        d.checkOut > query.checkOut.$gt
    ) || null;
  };

  try {
    const mk = () => ({
      _id: new mongoose.Types.ObjectId(),
      property: propId,
      guest: new mongoose.Types.ObjectId(),
      host: new mongoose.Types.ObjectId(),
      checkIn: new Date('2027-03-10T00:00:00.000Z'),
      checkOut: new Date('2027-03-12T00:00:00.000Z'),
      status: 'pending',
      pricing: { totalAmount: 4000 },
      payment: { status: 'pending' },
      save: async function () {
        if (this.status === 'confirmed' && !confirmedDocs.includes(this)) confirmedDocs.push(this);
        return this;
      },
      populate: async function () { return this; }
    });

    const b1 = mk();
    const b2 = mk();
    const results = await Promise.allSettled([
      confirmBookingPayment(b1, { razorpayPaymentId: 'pay_mock_a' }),
      confirmBookingPayment(b2, { razorpayPaymentId: 'pay_mock_b' })
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected' && r.reason?.statusCode === 409).length, 1);
    assert.equal(confirmedDocs.length, 1);
  } finally {
    Booking.findOne = origFindOne;
  }

  // Verify transaction path acquires Property write lock and passes session to queries
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  const origStartSession = mongoose.startSession;
  const origPropUpdateOne = Property.updateOne;
  const origFindById = Booking.findById;
  const txCalls = [];
  const fakeSession = {
    async withTransaction(fn) { return fn(); },
    async endSession() {}
  };
  const txBooking = {
    _id: new mongoose.Types.ObjectId(),
    property: propId,
    checkIn: new Date('2027-04-10T00:00:00.000Z'),
    checkOut: new Date('2027-04-12T00:00:00.000Z'),
    status: 'pending',
    pricing: { totalAmount: 5000 },
    payment: { status: 'pending' },
    $session() { return fakeSession; },
    async save(opts) { txCalls.push(['booking.save', Boolean(opts?.session)]); return this; },
    async populate() { return this; }
  };

  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
  mongoose.startSession = async () => fakeSession;
  Property.updateOne = async (filter, update, opts) => {
    txCalls.push(['property.lock', update.$inc?.bookingLockVersion, Boolean(opts?.session)]);
    return { modifiedCount: 1 };
  };
  Booking.findById = () => ({ session: async () => txBooking });
  Booking.findOne = () => ({ session: async () => null });

  try {
    const out = await confirmBookingPayment(txBooking, { razorpayPaymentId: 'pay_mock_tx' });
    assert.equal(out.status, 'confirmed');
    assert.deepEqual(txCalls, [
      ['property.lock', 1, true],
      ['booking.save', true]
    ]);
  } finally {
    mongoose.startSession = origStartSession;
    Property.updateOne = origPropUpdateOne;
    Booking.findById = origFindById;
    Booking.findOne = origFindOne;
    if (origReadyState) Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
    else delete mongoose.connection.readyState;
  }
});

test('Reviews, wishlist, and SEO endpoints enforce approvalStatus, validate comment, and protect orphan reviews', async () => {
  const userId = new mongoose.Types.ObjectId();
  const propId = new mongoose.Types.ObjectId();
  const reviewId = new mongoose.Types.ObjectId();

  const schemaDoc = new Property({
    title: 'Test Stay',
    description: 'Nice place',
    location: { address: '1 Rd', city: 'Goa', state: 'Goa', coordinates: { lat: 15, lng: 73 } },
    price: 1500,
    propertyType: 'villa',
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    maxGuests: 4,
    host: new mongoose.Types.ObjectId(),
    reviews: [{ user: userId, rating: 5, comment: 'x'.repeat(2001) }]
  });
  await assert.rejects(() => schemaDoc.validate(), /2000/);

  const rejectedProp = {
    _id: propId,
    approvalStatus: 'rejected',
    rejectionReason: 'Unsafe photos',
    isAvailable: false,
    reviews: [{ _id: reviewId, user: userId, rating: 4, comment: 'ok', likes: [] }],
    save: async () => { throw new Error('Should not save unapproved property'); }
  };
  const orphanReviewProp = {
    _id: propId,
    approvalStatus: 'approved',
    isAvailable: true,
    reviews: [{ _id: reviewId, user: null, rating: 5, comment: 'Legacy', likes: [] }],
    save: async () => { throw new Error('Non-admin should not delete orphan review'); }
  };

  const origPropFindById = Property.findById;
  const origPropFind = Property.find;
  const origPropFindOne = Property.findOne;
  const origUserFindById = User.findById;
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  try {
    Property.findById = async () => rejectedProp;

    const badTypeRes = createMockRes();
    await createPropertyReview(
      { params: { id: propId.toString() }, body: { rating: 5, comment: { $ne: '' } }, user: { _id: userId, role: 'guest' } },
      badTypeRes
    );
    assert.equal(badTypeRes.statusCode, 400);

    const tooLongRes = createMockRes();
    await createPropertyReview(
      { params: { id: propId.toString() }, body: { rating: 5, comment: 'a'.repeat(2001) }, user: { _id: userId, role: 'guest' } },
      tooLongRes
    );
    assert.equal(tooLongRes.statusCode, 400);

    const revRes = createMockRes();
    await createPropertyReview(
      { params: { id: propId.toString() }, body: { rating: 5, comment: 'Nice' }, user: { _id: userId, role: 'guest' } },
      revRes
    );
    assert.equal(revRes.statusCode, 404);
    assert.equal(rejectedProp.approvalStatus, 'rejected');
    assert.equal(rejectedProp.rejectionReason, 'Unsafe photos');

    const delRejRes = createMockRes();
    await deletePropertyReview(
      { params: { id: propId.toString(), reviewId: reviewId.toString() }, user: { _id: userId, role: 'guest' } },
      delRejRes
    );
    assert.equal(delRejRes.statusCode, 404);

    const likeRejRes = createMockRes();
    await toggleReviewHelpful(
      { params: { id: propId.toString(), reviewId: reviewId.toString() }, user: { _id: userId, role: 'guest' } },
      likeRejRes
    );
    assert.equal(likeRejRes.statusCode, 404);

    Property.findById = async () => orphanReviewProp;
    const orphanRes = createMockRes();
    await deletePropertyReview(
      { params: { id: propId.toString(), reviewId: reviewId.toString() }, user: { _id: userId, role: 'guest' } },
      orphanRes
    );
    assert.equal(orphanRes.statusCode, 403);

    // Wishlist blocks adding unapproved property, allows removing already-saved property
    Property.findById = async () => rejectedProp;
    const userAdd = { _id: userId, wishlist: [], save: async () => {}, populate: async () => {} };
    User.findById = async () => userAdd;
    const addRes = createMockRes();
    await toggleWishlist({ params: { propertyId: propId.toString() }, user: { _id: userId } }, addRes);
    assert.equal(addRes.statusCode, 404);
    assert.equal(userAdd.wishlist.length, 0);

    const userRemove = { _id: userId, wishlist: [propId], save: async () => {}, populate: async () => {} };
    User.findById = async () => userRemove;
    const remRes = createMockRes();
    await toggleWishlist({ params: { propertyId: propId.toString() }, user: { _id: userId } }, remRes);
    assert.equal(remRes.statusCode, 200);
    assert.equal(userRemove.wishlist.length, 0);

    let wishlistPopulateOpts = null;
    User.findById = () => ({
      populate: async (opts) => {
        wishlistPopulateOpts = opts;
        return { _id: userId, wishlist: [{ _id: 'ok-1' }, null] };
      }
    });
    const wlRes = createMockRes();
    await getWishlist({ user: { _id: userId } }, wlRes);
    assert.equal(wlRes.statusCode, 200);
    assert.equal(wlRes.body.wishlist.length, 1);
    assert.ok(wishlistPopulateOpts.match?.$or);
    assert.equal(wishlistPopulateOpts.match?.isAvailable, true);

    // SEO sitemap and property metadata filter out unapproved properties
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
    let sitemapFilter = null;
    let seoPropFilter = null;
    Property.find = (filter) => {
      sitemapFilter = filter;
      return { select() { return this; }, sort() { return this; }, limit() { return this; }, lean: async () => [] };
    };
    Property.findOne = (filter) => {
      seoPropFilter = filter;
      return { select() { return this; }, lean: async () => null };
    };
    const smRes = await invokeExpress(app, { url: '/sitemap.xml' });
    assert.equal(smRes.status, 200);
    assert.ok(Array.isArray(sitemapFilter.$or));
    assert.equal(sitemapFilter.isAvailable, true);

    const spRes = await invokeExpress(app, { url: `/api/seo/property/${propId.toString()}` });
    assert.equal(spRes.status, 404);
    assert.ok(Array.isArray(seoPropFilter.$or));
    assert.equal(seoPropFilter.isAvailable, true);
  } finally {
    Property.findById = origPropFindById;
    Property.find = origPropFind;
    Property.findOne = origPropFindOne;
    User.findById = origUserFindById;
    if (origReadyState) Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
    else delete mongoose.connection.readyState;
  }
});
