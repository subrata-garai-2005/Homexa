import crypto from 'crypto';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Property from '../models/Property.js';
import { getRazorpay } from '../config/razorpay.js';

const propertyConfirmLocks = new Map();

const withPropertyLock = async (propertyKey, fn) => {
  const key = String(propertyKey || 'global');
  const prev = propertyConfirmLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => next);
  propertyConfirmLocks.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (propertyConfirmLocks.get(key) === tail) {
      propertyConfirmLocks.delete(key);
    }
  }
};

const isStandaloneMongoError = (err) =>
  err?.code === 20 ||
  /Transaction numbers are only allowed on a replica set member or mongos|replica set/i.test(err?.message || '');

const applyPaymentMetadata = (target, { razorpayPaymentId, razorpaySignature, method, webhookVerified }) => {
  if (!target.payment) target.payment = {};
  if (razorpayPaymentId) target.payment.razorpayPaymentId = razorpayPaymentId;
  if (razorpaySignature) target.payment.razorpaySignature = razorpaySignature;
  if (method) target.payment.method = method;
  if (webhookVerified) {
    target.payment.webhookVerified = true;
    target.payment.webhookReceivedAt = new Date();
  }
};

const createConflictError = (message) => {
  const err = new Error(message);
  err.statusCode = 409;
  err.isConflict = true;
  return err;
};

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

  if (booking.payment.refundId) {
    if (booking.payment.status === 'refunded') {
      return {
        status: 'refunded',
        refundId: booking.payment.refundId,
        refundAmount: booking.payment.refundAmount || refundInr,
        alreadyRefunded: true
      };
    }
    return {
      status: 'refund_pending',
      refundId: booking.payment.refundId,
      refundAmount: booking.payment.refundAmount || refundInr,
      alreadyInitiated: true
    };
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

  if (booking.payment.status === 'paid' && ['confirmed', 'completed'].includes(booking.status)) {
    return booking;
  }

  const propertyId = booking.property?._id || booking.property;
  const paymentMeta = { razorpayPaymentId, razorpaySignature, method, webhookVerified };

  const finalizeRefundAndThrow = async (target, { reason, message }) => {
    if (target.payment.status !== 'refunded') {
      await initiateRazorpayRefund(target, {
        amount: target.pricing?.totalAmount || 0,
        reason
      });
    }
    await target.save();
    throw createConflictError(message);
  };

  let confirmedDoc = null;
  let usedTransaction = false;

  const canUseTransaction =
    mongoose.connection.readyState === 1 &&
    typeof mongoose.startSession === 'function' &&
    typeof booking.$session === 'function' &&
    typeof Property.updateOne === 'function';

  if (canUseTransaction) {
    const session = await mongoose.startSession();
    try {
      let txResult = null;
      await session.withTransaction(async () => {
        const current = await Booking.findById(booking._id).session(session);
        if (!current) {
          const notFoundErr = new Error('Booking not found');
          notFoundErr.statusCode = 404;
          throw notFoundErr;
        }
        if (!current.payment) current.payment = {};

        if (current.payment.status === 'paid' && ['confirmed', 'completed'].includes(current.status)) {
          txResult = { outcome: 'already_paid', doc: current };
          return;
        }

        if (['cancelled', 'rejected', 'completed'].includes(current.status)) {
          const priorStatus = current.status;
          applyPaymentMetadata(current, paymentMeta);
          current.payment.payoutStatus = 'not_applicable';
          if (current.payment.status !== 'refunded') {
            current.payment.status = 'refund_pending';
          }
          await current.save({ session });
          txResult = { outcome: 'terminal', priorStatus, doc: current };
          return;
        }

        // Write-lock parent property inside the transaction to prevent MongoDB snapshot write skew
        await Property.updateOne(
          { _id: propertyId },
          { $inc: { bookingLockVersion: 1 } },
          { session }
        );

        const conflict = await Booking.findOne({
          property: propertyId,
          status: 'confirmed',
          _id: { $ne: current._id },
          checkIn: { $lt: current.checkOut },
          checkOut: { $gt: current.checkIn }
        }).session(session);

        if (conflict) {
          current.status = 'cancelled';
          current.cancellation = {
            cancelledAt: new Date(),
            reason: 'Dates were confirmed by another guest concurrently; automatic refund required',
            refundAmount: current.pricing?.totalAmount || 0
          };
          applyPaymentMetadata(current, paymentMeta);
          current.payment.payoutStatus = 'not_applicable';
          if (current.payment.status !== 'refunded') {
            current.payment.status = 'refund_pending';
          }
          await current.save({ session });
          txResult = { outcome: 'conflict', doc: current };
          return;
        }

        current.payment.status = 'paid';
        applyPaymentMetadata(current, paymentMeta);
        current.payment.paidAt = new Date();
        current.payment.failureReason = '';
        if (!current.payment.payoutStatus || current.payment.payoutStatus === 'not_applicable') {
          current.payment.payoutStatus = 'pending';
        }
        current.status = 'confirmed';
        await current.save({ session });
        txResult = { outcome: 'confirmed', doc: current };
      });

      usedTransaction = true;
      if (txResult?.outcome === 'already_paid') {
        return txResult.doc;
      }
      if (txResult?.outcome === 'terminal') {
        await withPropertyLock(propertyId, async () => {
          const latest = (await Booking.findById(txResult.doc._id)) || txResult.doc;
          await finalizeRefundAndThrow(latest, {
            reason: `Payment captured after booking was ${txResult.priorStatus}`,
            message: `This booking was already ${txResult.priorStatus}. Your payment has been queued for an automatic refund.`
          });
        });
      }
      if (txResult?.outcome === 'conflict') {
        await withPropertyLock(propertyId, async () => {
          const latest = (await Booking.findById(txResult.doc._id)) || txResult.doc;
          await finalizeRefundAndThrow(latest, {
            reason: 'Concurrent date conflict auto-refund',
            message: 'Selected dates are no longer available. This reservation has been cancelled and your refund has been initiated.'
          });
        });
      }
      confirmedDoc = txResult.doc;
    } catch (txErr) {
      if (!isStandaloneMongoError(txErr)) {
        throw txErr;
      }
    } finally {
      await session.endSession().catch(() => {});
    }
  }

  if (!usedTransaction) {
    confirmedDoc = await withPropertyLock(propertyId, async () => {
      const target =
        mongoose.connection.readyState === 1 && typeof booking.$session === 'function'
          ? (await Booking.findById(booking._id)) || booking
          : booking;
      if (!target.payment) target.payment = {};

      if (target.payment.status === 'paid' && ['confirmed', 'completed'].includes(target.status)) {
        return target;
      }

      // Never resurrect a cancelled, rejected, or unpaid completed booking when a late capture arrives
      if (['cancelled', 'rejected', 'completed'].includes(target.status)) {
        const priorStatus = target.status;
        applyPaymentMetadata(target, paymentMeta);
        target.payment.payoutStatus = 'not_applicable';
        await finalizeRefundAndThrow(target, {
          reason: `Payment captured after booking was ${priorStatus}`,
          message: `This booking was already ${priorStatus}. Your payment has been queued for an automatic refund.`
        });
      }

      const conflict = await Booking.findOne({
        property: propertyId,
        status: 'confirmed',
        _id: { $ne: target._id },
        checkIn: { $lt: target.checkOut },
        checkOut: { $gt: target.checkIn }
      });

      if (conflict) {
        target.status = 'cancelled';
        target.cancellation = {
          cancelledAt: new Date(),
          reason: 'Dates were confirmed by another guest concurrently; automatic refund required',
          refundAmount: target.pricing?.totalAmount || 0
        };
        applyPaymentMetadata(target, paymentMeta);
        target.payment.payoutStatus = 'not_applicable';
        await finalizeRefundAndThrow(target, {
          reason: 'Concurrent date conflict auto-refund',
          message: 'Selected dates are no longer available. This reservation has been cancelled and your refund has been initiated.'
        });
      }

      target.payment.status = 'paid';
      applyPaymentMetadata(target, paymentMeta);
      target.payment.paidAt = new Date();
      target.payment.failureReason = '';
      if (!target.payment.payoutStatus || target.payment.payoutStatus === 'not_applicable') {
        target.payment.payoutStatus = 'pending';
      }
      target.status = 'confirmed';
      await target.save();
      return target;
    });
  }

  const populated = await confirmedDoc.populate([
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
