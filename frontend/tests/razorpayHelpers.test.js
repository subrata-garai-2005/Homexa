import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isInternationalCardError,
  formatRazorpayFailureMessage,
  formatRazorpayContact,
  buildRazorpayPrefill
} from '../src/utils/loadRazorpay.js';

test('formatRazorpayContact formats 10-digit Indian, 91-prefixed, and international phone numbers', () => {
  assert.equal(formatRazorpayContact('8918808600'), '+918918808600');
  assert.equal(formatRazorpayContact('91 89188 08600'), '+918918808600');
  assert.equal(formatRazorpayContact('+1 (415) 555-0199'), '+14155550199');
  assert.equal(formatRazorpayContact('123'), '');
  assert.equal(formatRazorpayContact(''), '');
});

test('buildRazorpayPrefill includes contact when valid and omits invalid phone', () => {
  assert.deepEqual(
    buildRazorpayPrefill({ name: 'Subrata', email: 's@example.com', phone: '8918808600' }),
    { name: 'Subrata', email: 's@example.com', contact: '+918918808600' }
  );
  assert.deepEqual(
    buildRazorpayPrefill({ name: 'Subrata', email: 's@example.com', phone: 'invalid' }),
    { name: 'Subrata', email: 's@example.com' }
  );
});

test('formatRazorpayFailureMessage detects international card errors from description or reason', () => {
  assert.equal(isInternationalCardError('International cards are not supported'), true);
  assert.match(
    formatRazorpayFailureMessage({ reason: 'international_transaction_not_allowed' }),
    /UPI, QR code, net banking, or an Indian debit\/credit card/i
  );
  assert.match(
    formatRazorpayFailureMessage({ description: 'Insufficient funds' }),
    /Insufficient funds/i
  );
});
