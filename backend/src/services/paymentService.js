import crypto from 'crypto';
import Booking from '../models/Booking.js';
import { getRazorpay } from '../config/razorpay.js';

/**
 * Check if mock payments are allowed in the current environment
 */
export const isMockPaymentsAllowed = () => {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_MOCK_PAYMENTS === 'true';
};

export const isMockPaymentId = (id = '') => {
  const val = String(id || '');
  return val.startsWith('order_mock_') || val.startsWith('pay_mock_') || val.startsWith('pay_webhook_') || val.startsWith('order_sim_');
};

export const buildRazorpayReceipt = (bookingId) => {
  // Razorpay enforces a strict 40-character maximum length for `receipt`
  const shortId = String(bookingId || '').slice(-12);
  const stamp = Date.now().toString(36);
  return `rcpt_${shortId}_${stamp}`.slice(0, 40);
};

export const getPaymentErrorMessage = (error, fallback = 'Payment request failed') => {
  return (
    error?.error?.description ||
    error?.description ||
    error?.message ||
    fallback
  );
};

// Safe timing comparison to prevent timing attacks
export const safeTimingCompare = (a, b) => {
  try {
    const bufA = Buffer.from(String(a || ''), 'utf8');
    const bufB = Buffer.from(String(b || ''), 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
};

/**
 * Attempt an automated Razorpay refund for a paid booking.
 * Gracefully falls back to `refund_pending` when gateway isn't configured or refund call fails.
 */
export const initiateRazorpayRefund = async (booking, { amount, reason = 'Booking cancelled' } = {}) => {
  if (!booking.payment) booking.payment = {};
  const refundInr = Math.max(0, Math.round(Number(amount ?? booking.pricing?.totalAmount ?? 0)));

  if (refundInr <= 0) {
    booking.payment.refundAmount = 0;
    booking.payment.payoutStatus = 'not_applicable';
    return { status: 'no_refund', refundId: null, refundAmount: 0 };
  }

  booking.payment.refundAmount = refundInr;
  booking.payment.payoutStatus = 'not_applicable';

  const paymentId = booking.payment.razorpayPaymentId;
  if (!paymentId || isMockPaymentId(paymentId)) {
    if (isMockPaymentId(paymentId) && isMockPaymentsAllowed()) {
      const mockRefundId = `rfnd_mock_${Date.now()}`;
      booking.payment.refundId = mockRefundId;
      booking.payment.status = 'refunded';
      booking.payment.refundedAt = new Date();
      return { status: 'refunded', refundId: mockRefundId, refundAmount: refundInr, mocked: true };
    }
    booking.payment.status = 'refund_pending';
    return { status: 'refund_pending', refundId: null, refundAmount: refundInr };
  }

  const razorpay = getRazorpay();
  if (!razorpay || typeof razorpay.payments?.refund !== 'function') {
    booking.payment.status = 'refund_pending';
    return { status: 'refund_pending', refundId: null, refundAmount: refundInr };
  }

  try {
    const refund = await razorpay.payments.refund(paymentId, {
      amount: refundInr * 100,
      speed: 'normal',
      notes: {
        bookingId: String(booking._id),
        reason: String(reason).slice(0, 120)
      }
    });
    booking.payment.refundId = refund?.id || booking.payment.refundId;
    if (refund?.status === 'processed') {
      booking.payment.status = 'refunded';
      booking.payment.refundedAt = new Date();
      return { status: 'refunded', refundId: refund.id, refundAmount: refundInr };
    }
    booking.payment.status = 'refund_pending';
    return { status: 'refund_pending', refundId: refund?.id || null, refundAmount: refundInr };
  } catch (err) {
    console.warn('Automated Razorpay refund deferred to manual review:', getPaymentErrorMessage(err));
    booking.payment.status = 'refund_pending';
    return { status: 'refund_pending', refundId: null, refundAmount: refundInr, error: getPaymentErrorMessage(err) };
  }
};

/**
 * Shared Payment Confirmation Service
 * Used by verifyPayment and webhook handler to ensure atomic, idempotent confirmation
 */
export const confirmBookingPayment = async (
  booking,
  { razorpayPaymentId, razorpaySignature, method = 'razorpay', webhookVerified = false }
) => {
  if (!booking.payment) booking.payment = {};

  if (booking.payment.status === 'paid' && booking.status === 'confirmed') {
    return booking;
  }

  // Never resurrect an already-cancelled booking when a late capture arrives
  if (booking.status === 'cancelled') {
    if (razorpayPaymentId) booking.payment.razorpayPaymentId = razorpayPaymentId;
    if (razorpaySignature) booking.payment.razorpaySignature = razorpaySignature;
    if (webhookVerified) {
      booking.payment.webhookVerified = true;
      booking.payment.webhookReceivedAt = new Date();
    }
    booking.payment.method = method;
    if (booking.payment.status !== 'refunded') {
      await initiateRazorpayRefund(booking, {
        amount: booking.pricing?.totalAmount || 0,
        reason: 'Payment captured after booking was cancelled'
      });
    }
    await booking.save();
    const cancelledErr = new Error(
      'This booking was already cancelled. Your payment has been queued for an automatic refund.'
    );
    cancelledErr.statusCode = 409;
    cancelledErr.isConflict = true;
    throw cancelledErr;
  }

  const propertyId = booking.property?._id || booking.property;
  const conflict = await Booking.findOne({
    property: propertyId,
    status: 'confirmed',
    _id: { $ne: booking._id },
    checkIn: { $lt: booking.checkOut },
    checkOut: { $gt: booking.checkIn }
  });

  if (conflict) {
    booking.status = 'cancelled';
    booking.cancellation = {
      cancelledAt: new Date(),
      reason: 'Dates were confirmed by another guest concurrently; automatic refund required',
      refundAmount: booking.pricing?.totalAmount || 0
    };
    if (razorpayPaymentId) booking.payment.razorpayPaymentId = razorpayPaymentId;
    if (razorpaySignature) booking.payment.razorpaySignature = razorpaySignature;
    if (webhookVerified) {
      booking.payment.webhookVerified = true;
      booking.payment.webhookReceivedAt = new Date();
    }
    await initiateRazorpayRefund(booking, {
      amount: booking.pricing?.totalAmount || 0,
      reason: 'Concurrent date conflict auto-refund'
    });
    await booking.save();
    const conflictErr = new Error(
      'Selected dates are no longer available. This reservation has been cancelled and your refund has been initiated.'
    );
    conflictErr.statusCode = 409;
    conflictErr.isConflict = true;
    throw conflictErr;
  }

  booking.payment.status = 'paid';
  if (razorpayPaymentId) booking.payment.razorpayPaymentId = razorpayPaymentId;
  if (razorpaySignature) booking.payment.razorpaySignature = razorpaySignature;
  booking.payment.method = method;
  booking.payment.paidAt = new Date();
  booking.payment.failureReason = '';
  if (!booking.payment.payoutStatus || booking.payment.payoutStatus === 'not_applicable') {
    booking.payment.payoutStatus = 'pending';
  }
  if (webhookVerified) {
    booking.payment.webhookVerified = true;
    booking.payment.webhookReceivedAt = new Date();
  }
  booking.status = 'confirmed';
  await booking.save();

  const populated = await booking.populate([
    { path: 'property', select: 'title location images' },
    { path: 'guest', select: 'name email notificationPrefs' },
    { path: 'host', select: 'name email notificationPrefs' }
  ]);

  try {
    const {
      getSupportRecipientEmail,
      sendBookingConfirmation,
      sendHostBookingNotification
    } = await import('../utils/mailTemplates.js');

    const tasks = [];
    if (populated.guest && populated.property && populated.guest.notificationPrefs?.emailBookings !== false) {
      tasks.push(sendBookingConfirmation(populated, populated.guest, populated.property));
    }
    if (populated.host && populated.property && populated.guest && populated.host.notificationPrefs?.emailBookings !== false) {
      tasks.push(sendHostBookingNotification(populated, populated.host, populated.property, populated.guest));
    }

    const adminEmail = getSupportRecipientEmail();
    const hostEmail = String(populated.host?.email || '').toLowerCase();
    const guestEmail = String(populated.guest?.email || '').toLowerCase();
    if (
      adminEmail &&
      adminEmail.toLowerCase() !== hostEmail &&
      adminEmail.toLowerCase() !== guestEmail &&
      populated.property &&
      populated.guest
    ) {
      tasks.push(
        sendHostBookingNotification(populated, populated.host, populated.property, populated.guest, {
          overrideTo: adminEmail,
          isAdminAlert: true
        })
      );
    }

    if (tasks.length) {
      const results = await Promise.allSettled(tasks);
      for (const r of results) {
        if (r.status === 'rejected' || r.value?.failed) {
          console.warn('Booking email delivery warning:', r.reason?.message || r.value?.error);
        }
      }
    }
  } catch (err) {
    console.error('Email dispatch error on payment confirmation:', err);
  }

  return populated;
};
