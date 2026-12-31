import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_32_chars_min';
process.env.NODE_ENV = 'test';

import { encryptAccountNumber } from '../src/models/User.js';
import Property from '../src/models/Property.js';
import Booking from '../src/models/Booking.js';
import { exportAdminReportCsv } from '../src/controllers/adminController.js';
import { updateBookingStatus, cancelBooking } from '../src/controllers/bookingController.js';
import worker from '../../deploy/worker.js';

const createMockRes = () => {
  let statusCode = 200;
  let body = null;
  const headers = {};
  return {
    status(c) { statusCode = c; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    json(b) { body = b; return this; },
    send(b) { body = b; return this; },
    get statusCode() { return statusCode; },
    get body() { return body; },
    get headers() { return headers; }
  };
};

test('encryptAccountNumber encrypts plaintext with AES-256-GCM and is idempotent', () => {
  const prevKey = process.env.PAYOUT_ENCRYPTION_KEY;
  process.env.PAYOUT_ENCRYPTION_KEY = 'dedicated-payout-encryption-key-test';
  try {
    const encrypted = encryptAccountNumber('123456789012');
    assert.ok(encrypted.startsWith('enc:v1:'));
    assert.equal(encrypted.includes('123456789012'), false);
    assert.equal(encryptAccountNumber(encrypted), encrypted);

    const [, , ivB64, tagB64, ctB64] = encrypted.split(':');
    const key = crypto.createHash('sha256').update(process.env.PAYOUT_ENCRYPTION_KEY).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const dec = Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
    assert.equal(dec, '123456789012');
  } finally {
    if (prevKey === undefined) delete process.env.PAYOUT_ENCRYPTION_KEY;
    else process.env.PAYOUT_ENCRYPTION_KEY = prevKey;
  }
});

test('exportAdminReportCsv prefixes leading-whitespace spreadsheet formula payloads', async () => {
  const origFind = Property.find;
  Property.find = () => ({
    populate() { return this; },
    sort() { return this; },
    lean: async () => [
      {
        _id: 'p1',
        title: '   =HYPERLINK("https://evil.example","Click")',
        location: { city: 'Goa' },
        propertyType: 'villa',
        price: 3000,
        isAvailable: true,
        host: { name: 'Host', email: 'h@example.com' }
      }
    ]
  });
  try {
    const res = createMockRes();
    await exportAdminReportCsv({ query: { type: 'properties' } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /"'   =HYPERLINK/);
  } finally {
    Property.find = origFind;
  }
});

test('updateBookingStatus and cancelBooking sanitize non-string reason payloads', async () => {
  const guestId = new mongoose.Types.ObjectId();
  const hostId = new mongoose.Types.ObjectId();
  const makeBooking = () => ({
    _id: new mongoose.Types.ObjectId(),
    guest: guestId,
    host: hostId,
    status: 'pending',
    checkIn: new Date(Date.now() + 86400000 * 10),
    pricing: { totalAmount: 2000 },
    payment: { status: 'pending', payoutStatus: 'pending' },
    save: async function () { return this; },
    populate: async function () { return this; }
  });

  const origFindById = Booking.findById;
  try {
    const b1 = makeBooking();
    Booking.findById = async () => b1;
    const r1 = createMockRes();
    await updateBookingStatus(
      { params: { id: b1._id.toString() }, body: { status: 'cancelled', reason: { $ne: '' } }, user: { _id: guestId, role: 'guest' } },
      r1
    );
    assert.equal(r1.statusCode, 200);
    assert.equal(typeof b1.cancellation.reason, 'string');
    assert.equal(b1.cancellation.reason, 'Cancelled by user');

    const b2 = makeBooking();
    Booking.findById = async () => b2;
    const r2 = createMockRes();
    await cancelBooking(
      { params: { id: b2._id.toString() }, body: { reason: ['bad'] }, user: { _id: hostId, role: 'guest' } },
      r2
    );
    assert.equal(r2.statusCode, 200);
    assert.equal(b2.cancellation.reason, 'Cancelled by host');
  } finally {
    Booking.findById = origFindById;
  }
});

test('Cloudflare Worker synthetic error responses include standard security headers', async () => {
  const origFetch = global.fetch;
  try {
    const preflight403 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' }
      }),
      {}
    );
    assert.equal(preflight403.status, 403);
    assert.equal(preflight403.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(preflight403.headers.get('X-Frame-Options'), 'DENY');

    const missing503 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', { method: 'GET' }),
      {}
    );
    assert.equal(missing503.status, 503);
    assert.equal(missing503.headers.get('X-Content-Type-Options'), 'nosniff');

    const sensitive403 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/%2eenv', { method: 'GET' }),
      {}
    );
    assert.equal(sensitive403.status, 403);
    assert.equal(sensitive403.headers.get('X-Content-Type-Options'), 'nosniff');

    global.fetch = async () => { throw new Error('offline'); };
    const down502 = await worker.fetch(
      new Request('https://homexa-bqs.pages.dev/api/properties', { method: 'GET' }),
      { BACKEND_URL: 'https://homexa-backend.onrender.com' }
    );
    assert.equal(down502.status, 502);
    assert.equal(down502.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(down502.headers.get('X-Frame-Options'), 'DENY');
  } finally {
    global.fetch = origFetch;
  }
});
