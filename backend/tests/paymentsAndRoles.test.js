import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';
process.env.ALLOW_MOCK_PAYMENTS = 'true';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_key';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_key_secret';

import Booking from '../src/models/Booking.js';
import Property from '../src/models/Property.js';
import User from '../src/models/User.js';
import RefreshToken from '../src/models/RefreshToken.js';
import PaymentWebhookLog from '../src/models/PaymentWebhookLog.js';
import {
  buildRazorpayReceipt,
  confirmBookingPayment,
  getPaymentErrorMessage
} from '../src/services/paymentService.js';
import { getRazorpay } from '../src/config/razorpay.js';
import { buildPropertyQuery } from '../src/services/propertyService.js';
import {
  createRazorpayOrder,
  verifyPayment,
  recordPaymentFailure,
  handleRazorpayWebhook
} from '../src/controllers/paymentController.js';
import { updateBookingStatus, respondToBooking, cancelBooking } from '../src/controllers/bookingController.js';
import {
  updateUserRole,
  verifyHost,
  toggleBlockUser,
  deleteUser,
  updatePropertyApproval,
  updateBookingPayoutStatus
} from '../src/controllers/adminController.js';
import { register, login, updatePayoutDetails } from '../src/controllers/authController.js';
import { protect, authorizeRoles, authorizeHost, authorizeAdmin } from '../src/middleware/auth.js';
import { validatePayoutDetailsPayload, validateRegisterPayload } from '../src/validators/authValidator.js';
import { bootstrapAdmin } from '../src/utils/bootstrapAdmin.js';
import jwt from 'jsonwebtoken';
import propertyRoutes from '../src/routes/propertyRoutes.js';
import bookingRoutes from '../src/routes/bookingRoutes.js';
import paymentRoutes from '../src/routes/paymentRoutes.js';
import authRoutes from '../src/routes/authRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    }
  };
};

test('seed.js contains no hardcoded demo user accounts or demoPassword', () => {
  const seedPath = path.join(__dirname, '..', 'seed.js');
  const content = fs.readFileSync(seedPath, 'utf8');
  assert.equal(content.includes('host@demo.com'), false);
  assert.equal(content.includes('guest@demo.com'), false);
  assert.equal(content.includes('admin@demo.com'), false);
  assert.equal(content.includes('demoPassword'), false);
  assert.equal(content.includes('SEED_DEMO_PASSWORD'), false);
});

test('Booking payment.status schema accepts refund_pending and refunded without ValidationError', async () => {
  const doc = new Booking({
    property: new mongoose.Types.ObjectId(),
    guest: new mongoose.Types.ObjectId(),
    host: new mongoose.Types.ObjectId(),
    checkIn: new Date(Date.now() + 86400000 * 5),
    checkOut: new Date(Date.now() + 86400000 * 7),
    totalGuests: 2,
    pricing: { nightlyRate: 1000, nights: 2, subtotal: 2000, totalAmount: 2000 },
    status: 'cancelled',
    payment: { status: 'refund_pending', refundAmount: 1800, payoutStatus: 'not_applicable' }
  });
  await doc.validate();

  doc.payment.status = 'refunded';
  await doc.validate();
  assert.equal(doc.payment.status, 'refunded');
});

test('buildRazorpayReceipt always stays within Razorpay 40-char limit and extracts SDK errors', () => {
  const id = new mongoose.Types.ObjectId().toString();
  const receipt = buildRazorpayReceipt(id);
  assert.ok(receipt.length > 0 && receipt.length <= 40, `Expected <= 40 chars, got ${receipt.length}: ${receipt}`);
  assert.equal(
    getPaymentErrorMessage({ error: { description: 'receipt: must be at most 40 characters' } }, 'fallback'),
    'receipt: must be at most 40 characters'
  );
});

test('createRazorpayOrder validates bookingId and sets mocked: true on idempotent mock reuse', async () => {
  const badRes = createMockRes();
  await createRazorpayOrder(
    { body: { bookingId: 'not-an-id' }, headers: {}, user: { _id: new mongoose.Types.ObjectId(), role: 'guest' } },
    badRes
  );
  assert.equal(badRes.statusCode, 400);

  const guestId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const propId = new mongoose.Types.ObjectId();
  const mockBooking = {
    _id: bookingId,
    guest: guestId,
    property: { _id: propId, title: 'Villa' },
    status: 'pending',
    createdAt: new Date(),
    checkIn: new Date(Date.now() + 86400000 * 5),
    checkOut: new Date(Date.now() + 86400000 * 7),
    pricing: { totalAmount: 1500 },
    payment: {
      razorpayOrderId: 'order_mock_12345',
      idempotencyKey: 'idemp_abc',
      status: 'pending'
    },
    save: async () => {}
  };

  const origFindById = Booking.findById;
  const origFind = Booking.find;
  Booking.findById = () => ({ populate: async () => mockBooking });
  Booking.find = async () => [];

  try {
    const res = createMockRes();
    await createRazorpayOrder(
      { body: { bookingId: bookingId.toString(), idempotencyKey: 'idemp_abc' }, headers: {}, user: { _id: guestId, role: 'guest' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.idempotentReused, true);
    assert.equal(res.body.mocked, true);
    assert.equal(res.body.order.amount, 150000);
  } finally {
    Booking.findById = origFindById;
    Booking.find = origFind;
  }
});

test('verifyPayment rejects mismatched order IDs and returns 409 on concurrent date conflict', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const propId = new mongoose.Types.ObjectId();
  const booking = {
    _id: bookingId,
    guest: guestId,
    host: new mongoose.Types.ObjectId(),
    property: { _id: propId, title: 'Villa' },
    status: 'pending',
    checkIn: new Date(Date.now() + 86400000 * 5),
    checkOut: new Date(Date.now() + 86400000 * 7),
    pricing: { totalAmount: 2000 },
    payment: { razorpayOrderId: 'order_mock_999', status: 'pending' },
    save: async function () { return this; },
    populate: async function () { return this; }
  };

  const origFindById = Booking.findById;
  const origFindOne = Booking.findOne;
  Booking.findById = () => ({ populate: async () => booking });
  Booking.findOne = async () => ({ _id: new mongoose.Types.ObjectId(), status: 'confirmed' }); // conflict!

  try {
    const mismatchRes = createMockRes();
    await verifyPayment(
      {
        body: {
          bookingId: bookingId.toString(),
          razorpay_order_id: 'order_mock_different',
          razorpay_payment_id: 'pay_mock_1',
          razorpay_signature: 'mock_signature'
        },
        user: { _id: guestId, role: 'guest' }
      },
      mismatchRes
    );
    assert.equal(mismatchRes.statusCode, 400);

    const conflictRes = createMockRes();
    await verifyPayment(
      {
        body: {
          bookingId: bookingId.toString(),
          razorpay_order_id: 'order_mock_999',
          razorpay_payment_id: 'pay_mock_1',
          razorpay_signature: 'mock_signature'
        },
        user: { _id: guestId, role: 'guest' }
      },
      conflictRes
    );
    assert.equal(conflictRes.statusCode, 409);
    assert.equal(booking.status, 'cancelled');
    assert.equal(booking.payment.status, 'refunded'); // mock auto-refund in dev/test
  } finally {
    Booking.findById = origFindById;
    Booking.findOne = origFindOne;
  }
});

test('confirmBookingPayment never resurrects a cancelled booking on late capture', async () => {
  const booking = {
    _id: new mongoose.Types.ObjectId(),
    property: new mongoose.Types.ObjectId(),
    status: 'cancelled',
    pricing: { totalAmount: 3000 },
    payment: { status: 'pending' },
    save: async function () { return this; }
  };
  await assert.rejects(
    confirmBookingPayment(booking, { razorpayPaymentId: 'pay_mock_late' }),
    (err) => err.statusCode === 409 && err.isConflict === true
  );
  assert.equal(booking.status, 'cancelled');
  assert.equal(booking.payment.status, 'refunded');
});

test('handleRazorpayWebhook blocks external isMockWebhook bypass and ignores late payment.failed on paid booking', async () => {
  const bypassRes = createMockRes();
  await handleRazorpayWebhook(
    {
      headers: {},
      body: { isMockWebhook: true, event: 'payment.captured' },
      rawBody: Buffer.from(JSON.stringify({ isMockWebhook: true, event: 'payment.captured' }))
    },
    bypassRes
  );
  assert.equal(bypassRes.statusCode, 400);

  const bookingId = new mongoose.Types.ObjectId();
  const paidBooking = {
    _id: bookingId,
    status: 'confirmed',
    pricing: { totalAmount: 1000 },
    payment: { status: 'paid', razorpayOrderId: 'order_paid_1' },
    save: async () => {
      throw new Error('Should not overwrite a paid booking on late payment.failed');
    }
  };

  const payload = {
    id: 'evt_late_fail_1',
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          id: 'pay_1',
          order_id: 'order_paid_1',
          notes: { bookingId: bookingId.toString() },
          error_description: 'Delayed failure'
        }
      }
    }
  };
  const rawBody = Buffer.from(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const origFindOneLog = PaymentWebhookLog.findOne;
  const origFindById = Booking.findById;
  const origLogSave = PaymentWebhookLog.prototype.save;
  PaymentWebhookLog.findOne = async () => null;
  PaymentWebhookLog.prototype.save = async function () { return this; };
  Booking.findById = async () => paidBooking;

  try {
    const okRes = createMockRes();
    await handleRazorpayWebhook(
      { headers: { 'x-razorpay-signature': sig }, body: payload, rawBody },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(paidBooking.payment.status, 'paid');
  } finally {
    PaymentWebhookLog.findOne = origFindOneLog;
    PaymentWebhookLog.prototype.save = origLogSave;
    Booking.findById = origFindById;
  }
});

test('recordPaymentFailure persists failure reason for pending booking and ignores paid bookings', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const pendingBooking = {
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    status: 'pending',
    payment: { status: 'pending', razorpayOrderId: 'order_fail_1' },
    save: async function () { this._saved = true; return this; }
  };
  const paidBooking = {
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    status: 'confirmed',
    payment: { status: 'paid', razorpayOrderId: 'order_paid_2' },
    save: async () => { throw new Error('Should not overwrite paid booking'); }
  };

  const origFindById = Booking.findById;
  try {
    Booking.findById = async () => pendingBooking;
    const res1 = createMockRes();
    await recordPaymentFailure(
      {
        body: {
          bookingId: pendingBooking._id.toString(),
          razorpay_order_id: 'order_fail_1',
          description: 'International cards are not supported. Please contact our support team for help'
        },
        user: { _id: guestId, role: 'guest' }
      },
      res1
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(pendingBooking.payment.status, 'failed');
    assert.match(pendingBooking.payment.failureReason, /International cards/i);
    assert.equal(pendingBooking._saved, true);

    Booking.findById = async () => paidBooking;
    const res2 = createMockRes();
    await recordPaymentFailure(
      {
        body: {
          bookingId: paidBooking._id.toString(),
          razorpay_order_id: 'order_paid_2',
          description: 'Delayed failure'
        },
        user: { _id: guestId, role: 'guest' }
      },
      res2
    );
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.ignored, true);
    assert.equal(paidBooking.payment.status, 'paid');

    const failLayer = paymentRoutes.stack.find((l) => l.route && l.route.path === '/failure' && l.route.methods.post);
    assert.ok(failLayer);
    assert.equal(failLayer.route.stack.some((s) => s.handle === protect), true);
  } finally {
    Booking.findById = origFindById;
  }
});

test('updateBookingStatus restricts completed status to host/admin and cancelBooking protects paid modal dismiss race', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const hostId = new mongoose.Types.ObjectId();
  const booking = {
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    host: hostId,
    status: 'confirmed',
    checkIn: new Date(Date.now() + 86400000 * 10),
    pricing: { totalAmount: 2000 },
    payment: { status: 'paid' },
    save: async function () { return this; },
    populate: async function () { return this; }
  };

  const origFindById = Booking.findById;
  Booking.findById = async () => booking;

  try {
    const guestCompleteRes = createMockRes();
    await updateBookingStatus(
      { params: { id: booking._id.toString() }, body: { status: 'completed' }, user: { _id: guestId, role: 'guest' } },
      guestCompleteRes
    );
    assert.equal(guestCompleteRes.statusCode, 403);

    const dismissPaidRes = createMockRes();
    await cancelBooking(
      { params: { id: booking._id.toString() }, body: { reason: 'Payment cancelled by user' }, user: { _id: guestId, role: 'guest' } },
      dismissPaidRes
    );
    assert.equal(dismissPaidRes.statusCode, 409);
    assert.equal(booking.status, 'confirmed');
  } finally {
    Booking.findById = origFindById;
  }
});

test('Role separation: authorizeHost restricts host routes to admin only, verifyHost rejects non-admin, and demoting clears verification', async () => {
  const hasMiddleware = (router, pathStr, method, mw) => {
    const layer = router.stack.find((l) => l.route && l.route.path === pathStr && l.route.methods[method]);
    return Boolean(layer && layer.route.stack.some((s) => s.handle === mw));
  };

  assert.equal(hasMiddleware(propertyRoutes, '/host/my-properties', 'get', authorizeHost), true);
  assert.equal(hasMiddleware(bookingRoutes, '/host-bookings', 'get', authorizeHost), true);
  assert.equal(hasMiddleware(paymentRoutes, '/host-payouts', 'get', authorizeHost), true);
  assert.equal(hasMiddleware(authRoutes, '/payout-details', 'put', authorizeHost), true);

  let nextCalled = false;
  const guestRes = createMockRes();
  authorizeHost({ user: { role: 'guest', isHost: false } }, guestRes, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(guestRes.statusCode, 403);

  const legacyHostRes = createMockRes();
  authorizeHost({ user: { role: 'host', isHost: true } }, legacyHostRes, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(legacyHostRes.statusCode, 403);

  const adminHostRes = createMockRes();
  authorizeHost({ user: { role: 'admin', isHost: true } }, adminHostRes, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  const adminRes = createMockRes();
  authorizeAdmin({ user: { role: 'host', isHost: true } }, adminRes, () => { nextCalled = true; });
  assert.equal(adminRes.statusCode, 403);

  const targetUser = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Ravi Host',
    role: 'host',
    isHost: true,
    hostVerified: true,
    hostVerifiedAt: new Date(),
    hostVerifiedBy: null,
    save: async function () { return this; }
  };
  const adminId = new mongoose.Types.ObjectId();
  const origFindById = User.findById;
  User.findById = () => ({ select: async () => targetUser });

  try {
    const verifyRes = createMockRes();
    await verifyHost(
      { params: { id: targetUser._id.toString() }, body: { verified: true }, user: { _id: adminId, role: 'admin' } },
      verifyRes
    );
    assert.equal(verifyRes.statusCode, 400);

    const rejectHostRoleRes = createMockRes();
    await updateUserRole(
      { params: { id: targetUser._id.toString() }, body: { role: 'host' }, user: { _id: adminId, role: 'admin' } },
      rejectHostRoleRes
    );
    assert.equal(rejectHostRoleRes.statusCode, 400);

    const demoteRes = createMockRes();
    await updateUserRole(
      { params: { id: targetUser._id.toString() }, body: { role: 'guest' }, user: { _id: adminId, role: 'admin' } },
      demoteRes
    );
    assert.equal(demoteRes.statusCode, 200);
    assert.equal(targetUser.role, 'guest');
    assert.equal(targetUser.isHost, false);
    assert.equal(targetUser.hostVerified, false);
  } finally {
    User.findById = origFindById;
  }
});

test('validatePayoutDetailsPayload and updatePayoutDetails mask bank account numbers cleanly', async () => {
  assert.equal(validatePayoutDetailsPayload({ method: 'upi', upiId: 'invalid' }).valid, false);
  assert.equal(validatePayoutDetailsPayload({ method: 'upi', upiId: 'host.name@okaxis' }).valid, true);
  assert.equal(
    validatePayoutDetailsPayload({
      method: 'bank',
      accountHolderName: 'Asha Rao',
      bankName: 'HDFC Bank',
      accountNumber: '123456789012',
      ifscCode: 'bad'
    }).valid,
    false
  );

  const hostDoc = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Asha Rao',
    email: 'asha@example.com',
    role: 'host',
    isHost: true,
    payoutDetails: {},
    save: async function () { return this; }
  };
  const origFindById = User.findById;
  User.findById = () => ({ select: async () => hostDoc });

  try {
    const res = createMockRes();
    await updatePayoutDetails(
      {
        user: { _id: hostDoc._id, role: 'host', isHost: true },
        body: {
          method: 'bank',
          accountHolderName: 'Asha Rao',
          bankName: 'HDFC Bank',
          accountNumber: '123456789012',
          ifscCode: 'hdfc0001234'
        }
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.payoutDetails.accountNumberLast4, '9012');
    assert.equal(res.body.user.payoutDetails.ifscCode, 'HDFC0001234');
    assert.equal(res.body.user.payoutDetails.accountNumber, undefined);
  } finally {
    User.findById = origFindById;
  }
});

test('updateBookingPayoutStatus marks confirmed booking paid out and refund_pending as refunded', async () => {
  const bk = {
    _id: new mongoose.Types.ObjectId(),
    status: 'confirmed',
    payment: { status: 'paid', payoutStatus: 'pending' },
    save: async function () { return this; },
    populate: async function () { return this; }
  };
  const origFindById = Booking.findById;
  Booking.findById = async () => bk;

  try {
    const res1 = createMockRes();
    await updateBookingPayoutStatus(
      { params: { id: bk._id.toString() }, body: { payoutStatus: 'paid' } },
      res1
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(bk.payment.payoutStatus, 'paid');

    bk.status = 'cancelled';
    bk.payment.status = 'refund_pending';
    const res2 = createMockRes();
    await updateBookingPayoutStatus(
      { params: { id: bk._id.toString() }, body: { paymentStatus: 'refunded', refundId: 'rfnd_manual_1' } },
      res2
    );
    assert.equal(res2.statusCode, 200);
    assert.equal(bk.payment.status, 'refunded');
    assert.equal(bk.payment.refundId, 'rfnd_manual_1');
    assert.equal(bk.payment.payoutStatus, 'not_applicable');
  } finally {
    Booking.findById = origFindById;
  }
});

test('seedAdmin.js uses env vars with no hardcoded credentials and seed.js uses 10 local stay images', () => {
  const seedAdminPath = path.join(__dirname, '..', 'seedAdmin.js');
  const seedAdminContent = fs.readFileSync(seedAdminPath, 'utf8');
  assert.ok(seedAdminContent.includes('ADMIN_EMAIL'));
  assert.ok(seedAdminContent.includes('ADMIN_PASSWORD'));
  assert.equal(seedAdminContent.includes('admin@demo.com'), false);

  const seedContent = fs.readFileSync(path.join(__dirname, '..', 'seed.js'), 'utf8');
  const matches = seedContent.match(/\/assets\/stays\/[a-z0-9-]+\.(jpg|webp|png)/g) || [];
  assert.equal(new Set(matches).size, 10);
});

test('RBAC: signup rejects host and admin roles, GET /me exists, blocked users get 403 in protect and login', async () => {
  assert.equal(validateRegisterPayload({ name: 'Test', email: 't@example.com', password: 'password123', role: 'guest' }).valid, true);
  assert.equal(validateRegisterPayload({ name: 'Test', email: 't@example.com', password: 'password123', role: 'host' }).valid, false);
  assert.equal(validateRegisterPayload({ name: 'Test', email: 't@example.com', password: 'password123', role: 'admin' }).valid, false);

  const badHostRoleRes = createMockRes();
  await register({ body: { name: 'HostTry', email: 'h2@example.com', password: 'password123', role: 'host' } }, badHostRoleRes);
  assert.equal(badHostRoleRes.statusCode, 400);

  const badRoleRes = createMockRes();
  await register({ body: { name: 'Hacker', email: 'h@example.com', password: 'password123', role: 'admin' } }, badRoleRes);
  assert.equal(badRoleRes.statusCode, 400);

  const meLayer = authRoutes.stack.find((l) => l.route && l.route.path === '/me' && l.route.methods.get);
  assert.ok(meLayer);
  assert.equal(meLayer.route.stack.some((s) => s.handle === protect), true);

  const blockedUser = {
    _id: new mongoose.Types.ObjectId(),
    email: 'blocked@example.com',
    role: 'guest',
    isHost: false,
    isBlocked: true,
    comparePassword: async () => true
  };
  const origFindOne = User.findOne;
  const origFindById = User.findById;
  User.findOne = () => ({ select: async () => blockedUser });
  User.findById = () => ({ select: async () => blockedUser });

  try {
    const loginRes = createMockRes();
    await login({ body: { email: 'blocked@example.com', password: 'password123' } }, loginRes);
    assert.equal(loginRes.statusCode, 403);
    assert.equal(loginRes.body.code, 'ACCOUNT_BLOCKED');

    const token = jwt.sign({ id: blockedUser._id, type: 'access' }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const protectRes = createMockRes();
    let called = false;
    await protect({ headers: { authorization: `Bearer ${token}` } }, protectRes, () => { called = true; });
    assert.equal(called, false);
    assert.equal(protectRes.statusCode, 403);
    assert.equal(protectRes.body.code, 'ACCOUNT_BLOCKED');
  } finally {
    User.findOne = origFindOne;
    User.findById = origFindById;
  }
});

test('respondToBooking enforces host ownership and handles accept/reject', async () => {
  const hostId = new mongoose.Types.ObjectId();
  const otherHostId = new mongoose.Types.ObjectId();
  const booking = {
    _id: new mongoose.Types.ObjectId(),
    host: hostId,
    guest: new mongoose.Types.ObjectId(),
    status: 'pending',
    pricing: { totalAmount: 2500 },
    payment: { status: 'pending', payoutStatus: 'pending' },
    hostDecision: { status: 'pending' },
    save: async function () { return this; },
    populate: async function () { return this; }
  };

  const origFindById = Booking.findById;
  Booking.findById = async () => booking;
  try {
    const unauthRes = createMockRes();
    await respondToBooking(
      { params: { id: booking._id.toString() }, body: { action: 'accept' }, user: { _id: otherHostId, role: 'host', isHost: true } },
      unauthRes
    );
    assert.equal(unauthRes.statusCode, 403);

    const acceptRes = createMockRes();
    await respondToBooking(
      { params: { id: booking._id.toString() }, body: { action: 'accept', note: 'Welcome!' }, user: { _id: hostId, role: 'host', isHost: true } },
      acceptRes
    );
    assert.equal(acceptRes.statusCode, 200);
    assert.equal(booking.hostDecision.status, 'accepted');

    const rejectRes = createMockRes();
    await respondToBooking(
      { params: { id: booking._id.toString() }, body: { action: 'reject', note: 'Maintenance' }, user: { _id: hostId, role: 'host', isHost: true } },
      rejectRes
    );
    assert.equal(rejectRes.statusCode, 200);
    assert.equal(booking.status, 'rejected');
    assert.equal(booking.hostDecision.status, 'rejected');
    assert.equal(booking.payment.payoutStatus, 'not_applicable');
  } finally {
    Booking.findById = origFindById;
  }
});

test('Admin controls: property approval, block/unblock revokes tokens, delete guards self, and query filters approved stays', async () => {
  const adminId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const targetUser = {
    _id: userId,
    isBlocked: false,
    save: async function () { return this; },
    deleteOne: async function () { this._deleted = true; }
  };
  const targetProp = {
    _id: new mongoose.Types.ObjectId(),
    approvalStatus: 'pending',
    rejectionReason: '',
    isAvailable: true,
    save: async function () { return this; }
  };

  let revokedTokensCount = 0;
  const origUserFindById = User.findById;
  const origPropFindById = Property.findById;
  const origUpdateMany = RefreshToken.updateMany;
  User.findById = (id) => ({
    select: async () => (String(id) === String(userId) ? targetUser : null),
    then: (res, rej) => Promise.resolve(String(id) === String(userId) ? targetUser : null).then(res, rej)
  });
  Property.findById = () => ({ populate: async () => targetProp });
  RefreshToken.updateMany = async () => { revokedTokensCount++; return { modifiedCount: 1 }; };

  try {
    const selfBlock = createMockRes();
    await toggleBlockUser({ params: { id: adminId.toString() }, body: { isBlocked: true }, user: { _id: adminId } }, selfBlock);
    assert.equal(selfBlock.statusCode, 400);

    const blockRes = createMockRes();
    await toggleBlockUser({ params: { id: userId.toString() }, body: { isBlocked: true }, user: { _id: adminId } }, blockRes);
    assert.equal(blockRes.statusCode, 200);
    assert.equal(targetUser.isBlocked, true);
    assert.equal(revokedTokensCount, 1);

    const selfDel = createMockRes();
    await deleteUser({ params: { id: adminId.toString() }, user: { _id: adminId } }, selfDel);
    assert.equal(selfDel.statusCode, 400);

    const delRes = createMockRes();
    await deleteUser({ params: { id: userId.toString() }, user: { _id: adminId } }, delRes);
    assert.equal(delRes.statusCode, 200);
    assert.equal(targetUser._deleted, true);

    const rejProp = createMockRes();
    await updatePropertyApproval({ params: { id: targetProp._id.toString() }, body: { status: 'rejected', reason: 'Blurry photos' } }, rejProp);
    assert.equal(rejProp.statusCode, 200);
    assert.equal(targetProp.approvalStatus, 'rejected');
    assert.equal(targetProp.isAvailable, false);
    assert.equal(targetProp.rejectionReason, 'Blurry photos');

    const appProp = createMockRes();
    await updatePropertyApproval({ params: { id: targetProp._id.toString() }, body: { status: 'approved' } }, appProp);
    assert.equal(appProp.statusCode, 200);
    assert.equal(targetProp.approvalStatus, 'approved');
    assert.equal(targetProp.isAvailable, true);
    assert.equal(targetProp.rejectionReason, '');

    const q = buildPropertyQuery({ search: 'Goa' });
    assert.ok(Array.isArray(q.$and));
    assert.equal(q.$and.length, 2);

    let rolePass = false;
    const roleDenied = createMockRes();
    authorizeRoles('admin')({ user: { role: 'guest', isHost: false } }, roleDenied, () => { rolePass = true; });
    assert.equal(rolePass, false);
    assert.equal(roleDenied.statusCode, 403);
  } finally {
    User.findById = origUserFindById;
    Property.findById = origPropFindById;
    RefreshToken.updateMany = origUpdateMany;
  }
});

test('bootstrapAdmin skips when unconfigured, creates missing admin, and syncs password only when enabled', async () => {
  const skipped = await bootstrapAdmin({ env: {} });
  assert.equal(skipped.status, 'skipped');

  const origFindOne = User.findOne;
  const origCreate = User.create;
  let createdDoc = null;
  let existingUser = null;

  User.findOne = () => ({ select: async () => existingUser });
  User.create = async (doc) => {
    createdDoc = doc;
    return { ...doc, _id: new mongoose.Types.ObjectId() };
  };

  try {
    const created = await bootstrapAdmin({
      env: { ADMIN_NAME: 'Site Owner', ADMIN_EMAIL: 'Owner@Example.com', ADMIN_PASSWORD: 'StrongPassword@123' }
    });
    assert.equal(created.status, 'created');
    assert.equal(createdDoc.email, 'owner@example.com');
    assert.equal(createdDoc.role, 'admin');
    assert.equal(createdDoc.isHost, true);
    assert.equal(createdDoc.isBlocked, false);

    existingUser = {
      email: 'owner@example.com',
      name: 'Site Owner',
      role: 'guest',
      isHost: false,
      isBlocked: true,
      hostVerified: false,
      password: 'old',
      comparePassword: async () => false,
      save: async function () { this._saved = true; }
    };

    const upgraded = await bootstrapAdmin({
      env: { ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'NewPassword@123' },
      forcePasswordSync: true
    });
    assert.equal(upgraded.status, 'updated');
    assert.equal(existingUser.role, 'admin');
    assert.equal(existingUser.isHost, true);
    assert.equal(existingUser.isBlocked, false);
    assert.equal(existingUser.hostVerified, true);
    assert.equal(existingUser.password, 'NewPassword@123');
    assert.equal(existingUser._saved, true);
  } finally {
    User.findOne = origFindOne;
    User.create = origCreate;
  }
});

test('getRazorpay trims credentials and refreshes instance on key rotation', () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  try {
    process.env.RAZORPAY_KEY_ID = '  rzp_test_firstkey12345  ';
    process.env.RAZORPAY_KEY_SECRET = '  firstsecret123456789012  ';
    const client1 = getRazorpay();
    assert.ok(client1);
    assert.equal(client1.key_id, 'rzp_test_firstkey12345');

    process.env.RAZORPAY_KEY_ID = 'rzp_test_firstkey12345';
    process.env.RAZORPAY_KEY_SECRET = 'secondsecret12345678901';
    const client2 = getRazorpay();
    assert.ok(client2);
    assert.notEqual(client2, client1);
    assert.equal(client2.key_secret, 'secondsecret12345678901');
  } finally {
    if (prevId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevId;
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
  }
});

test('handleRazorpayWebhook rejects non-INR currency mismatch on payment.captured', async () => {
  const bookingId = new mongoose.Types.ObjectId();
  const pendingBooking = {
    _id: bookingId,
    status: 'pending',
    pricing: { totalAmount: 4500 },
    payment: { status: 'pending', razorpayOrderId: 'order_usd_mismatch' },
    save: async () => {
      throw new Error('Should not confirm booking with mismatched currency');
    }
  };

  const payload = {
    id: 'evt_currency_mismatch_1',
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_usd_1',
          order_id: 'order_usd_mismatch',
          amount: 450000,
          currency: 'USD',
          notes: { bookingId: bookingId.toString() }
        }
      }
    }
  };
  const rawBody = Buffer.from(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const origFindOneLog = PaymentWebhookLog.findOne;
  const origFindById = Booking.findById;
  const origLogSave = PaymentWebhookLog.prototype.save;
  let savedLog = null;
  PaymentWebhookLog.findOne = async () => null;
  PaymentWebhookLog.prototype.save = async function () { savedLog = this; return this; };
  Booking.findById = async () => pendingBooking;

  try {
    const res = createMockRes();
    await handleRazorpayWebhook(
      { headers: { 'x-razorpay-signature': sig }, body: payload, rawBody },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /currency mismatch/i);
    assert.equal(savedLog.status, 'failed');
  } finally {
    PaymentWebhookLog.findOne = origFindOneLog;
    PaymentWebhookLog.prototype.save = origLogSave;
    Booking.findById = origFindById;
  }
});

test('recordPaymentFailure persists failure reason for pending booking and ignores paid bookings', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const pendingBooking = {
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    status: 'pending',
    payment: { status: 'pending', razorpayOrderId: 'order_fail_1' },
    save: async function () { this._saved = true; return this; }
  };
  const paidBooking = {
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    status: 'confirmed',
    payment: { status: 'paid', razorpayOrderId: 'order_paid_2' },
    save: async () => { throw new Error('Should not overwrite paid booking'); }
  };

  const origFindById = Booking.findById;
  try {
    Booking.findById = async () => pendingBooking;
    const res1 = createMockRes();
    await recordPaymentFailure(
      {
        body: {
          bookingId: pendingBooking._id.toString(),
          razorpay_order_id: 'order_fail_1',
          description: 'International cards are not supported. Please contact our support team for help'
        },
        user: { _id: guestId, role: 'guest' }
      },
      res1
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(pendingBooking.payment.status, 'failed');
    assert.match(pendingBooking.payment.failureReason, /International cards/i);
    assert.equal(pendingBooking._saved, true);

    Booking.findById = async () => paidBooking;
    const res2 = createMockRes();
    await recordPaymentFailure(
      {
        body: {
          bookingId: paidBooking._id.toString(),
          razorpay_order_id: 'order_paid_2',
          description: 'Delayed failure'
        },
        user: { _id: guestId, role: 'guest' }
      },
      res2
    );
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.ignored, true);
    assert.equal(paidBooking.payment.status, 'paid');

    const failLayer = paymentRoutes.stack.find((l) => l.route && l.route.path === '/failure' && l.route.methods.post);
    assert.ok(failLayer);
    assert.equal(failLayer.route.stack.some((s) => s.handle === protect), true);
  } finally {
    Booking.findById = origFindById;
  }
});
