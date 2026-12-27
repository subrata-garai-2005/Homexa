import crypto from 'crypto';
import Booking from '../models/Booking.js';

/**
 * Check if mock payments are allowed in the current environment
 */
export const isMockPaymentsAllowed = () => {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_MOCK_PAYMENTS === 'true';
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
 * Shared Payment Confirmation Service
 * Used by verifyPayment and webhook handler to ensure atomic, idempotent confirmation
 */
export const confirmBookingPayment = async (
  booking,
  { razorpayPaymentId, razorpaySignature, method = 'razorpay', webhookVerified = false }
) => {
  if (booking.payment?.status === 'paid' && booking.status === 'confirmed') {
    return booking;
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
      reason: 'Dates were confirmed by another guest concurrently; automatic refund required'
    };
    if (!booking.payment) booking.payment = {};
    if (razorpayPaymentId) booking.payment.razorpayPaymentId = razorpayPaymentId;
    booking.payment.status = 'refund_pending';
    await booking.save();
    const conflictErr = new Error(
      'Selected dates are no longer available. This reservation has been cancelled and will be refunded.'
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
