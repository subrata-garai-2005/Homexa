import mongoose from 'mongoose';
import crypto from 'crypto';
import { getRazorpay } from '../config/razorpay.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import PaymentWebhookLog from '../models/PaymentWebhookLog.js';
import {
  isMockPaymentsAllowed,
  isMockPaymentId,
  buildRazorpayReceipt,
  getPaymentErrorMessage,
  safeTimingCompare,
  confirmBookingPayment,
  initiateRazorpayRefund
} from '../services/paymentService.js';

export { isMockPaymentsAllowed, confirmBookingPayment };

const isValidObjectId = (id) => Boolean(id && mongoose.Types.ObjectId.isValid(String(id)));

/**
 * Create a Razorpay Order with Idempotency Support
 * Prevents duplicate orders and verifies booking validity
 */
export const createRazorpayOrder = async (req, res) => {
  try {
    const { bookingId, idempotencyKey } = req.body || {};
    const clientKey = idempotencyKey || req.headers['x-idempotency-key'];

    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required' });
    }

    const booking = await Booking.findById(bookingId).populate('property');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (!booking.property) {
      return res.status(404).json({ success: false, message: 'Associated property listing is no longer available' });
    }

    if (booking.guest.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized for this booking' });
    }

    if (!booking.payment) booking.payment = {};

    // 1. Booking Status Guard
    if (['cancelled', 'rejected', 'completed'].includes(booking.status)) {
      return res.status(409).json({
        success: false,
        message: `This booking is ${booking.status} and cannot be paid`
      });
    }
    if (booking.status === 'confirmed' || booking.payment.status === 'paid') {
      return res.status(400).json({ success: false, message: 'This booking is already paid and confirmed' });
    }

    // 2. Expiry Guard (30 minutes)
    const PENDING_EXPIRY_MS = 30 * 60 * 1000;
    if (Date.now() - new Date(booking.createdAt).getTime() > PENDING_EXPIRY_MS) {
      booking.status = 'cancelled';
      booking.cancellation = {
        cancelledAt: new Date(),
        reason: 'Auto-expired: payment not completed within 30 minutes'
      };
      await booking.save();
      return res.status(409).json({ success: false, message: 'Booking session has expired. Please create a new booking.' });
    }

    // 3. Validate payable amount
    const amountPaise = Math.round(Number(booking.pricing?.totalAmount) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return res.status(400).json({ success: false, message: 'Invalid booking total amount. Minimum payable amount is ₹1.' });
    }

    // 4. Overlap check against newly confirmed bookings
    const overlapping = await Booking.find({
      property: booking.property._id,
      status: 'confirmed',
      _id: { $ne: booking._id },
      $or: [
        { checkIn: { $lt: booking.checkOut }, checkOut: { $gt: booking.checkIn } }
      ]
    });

    if (overlapping.length > 0) {
      booking.status = 'cancelled';
      booking.cancellation = {
        cancelledAt: new Date(),
        reason: 'Dates became unavailable before payment'
      };
      await booking.save();
      return res.status(409).json({ success: false, message: 'Selected dates are no longer available. Please select different dates.' });
    }

    // 5. Idempotency check: if an order exists with this key for this booking, return it cleanly
    const configuredKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
    const orderCurrency = 'INR';
    if (clientKey && booking.payment.idempotencyKey === clientKey && booking.payment.razorpayOrderId) {
      const reusedMocked = isMockPaymentId(booking.payment.razorpayOrderId);
      if (reusedMocked && !isMockPaymentsAllowed()) {
        // Fall through to create a real order if mock mode was turned off
      } else {
        return res.json({
          success: true,
          order: {
            id: booking.payment.razorpayOrderId,
            amount: amountPaise,
            currency: orderCurrency
          },
          key: reusedMocked ? 'rzp_test_mock_key' : configuredKeyId,
          mocked: reusedMocked,
          idempotentReused: true,
          booking
        });
      }
    }

    const razorpay = getRazorpay();

    if (!razorpay) {
      if (!isMockPaymentsAllowed()) {
        return res.status(503).json({ success: false, message: 'Payment gateway is not configured on the server.' });
      }

      // Mock order strictly for allowed dev/demo environments
      const mockOrder = {
        id: `order_mock_${Date.now()}`,
        amount: amountPaise,
        currency: 'INR',
        receipt: buildRazorpayReceipt(booking._id),
        status: 'created'
      };
      booking.payment.razorpayOrderId = mockOrder.id;
      if (clientKey) booking.payment.idempotencyKey = clientKey;
      await booking.save();

      return res.json({
        success: true,
        order: mockOrder,
        key: 'rzp_test_mock_key',
        mocked: true,
        booking
      });
    }

    // Razorpay enforces max 40 chars on `receipt`
    const options = {
      amount: amountPaise,
      currency: orderCurrency,
      receipt: buildRazorpayReceipt(booking._id),
      notes: {
        bookingId: booking._id.toString(),
        propertyTitle: String(booking.property?.title || 'Homexa Stay').slice(0, 120)
      }
    };

    const order = await razorpay.orders.create(options);

    booking.payment.razorpayOrderId = order.id;
    booking.payment.failureReason = '';
    if (clientKey) booking.payment.idempotencyKey = clientKey;
    await booking.save();

    res.json({
      success: true,
      order,
      key: configuredKeyId,
      booking
    });
  } catch (error) {
    const gatewayMsg = getPaymentErrorMessage(error, 'Failed to create payment order');
    const gatewayCode = error?.error?.code || error?.code || '';
    console.error('Razorpay order error:', { statusCode: error?.statusCode, code: gatewayCode, message: gatewayMsg });
    const isAuthErr = error?.statusCode === 401 || /authentication failed/i.test(gatewayMsg);
    const isBadReq = error?.statusCode === 400;
    const status = isAuthErr ? 502 : isBadReq ? 400 : 500;
    res.status(status).json({
      success: false,
      message: isAuthErr
        ? 'Payment gateway authentication failed. Please check Razorpay API keys.'
        : isBadReq
          ? `Payment order rejected: ${gatewayMsg}`
          : 'Failed to create payment order. Please try again.'
    });
  }
};

/**
 * Standard Client-side Verification (Fallback / Immediate redirect)
 * Validates HMAC SHA-256 signature, booking ownership, and prevents signature reuse
 */
export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
      return res.status(400).json({ success: false, message: 'Missing payment details' });
    }

    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId' });
    }

    const booking = await Booking.findById(bookingId).populate('property');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // 1. Authorization: Only the guest who booked or admin can verify payment
    if (booking.guest.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to verify payment for this booking' });
    }

    // 2. Prevent signature replay: Ensure razorpay_order_id matches the order generated for this specific booking
    if (!booking.payment?.razorpayOrderId || booking.payment.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ success: false, message: 'Payment order ID does not match this booking record' });
    }

    // 3. Status checks
    if (['cancelled', 'rejected'].includes(booking.status)) {
      return res.status(409).json({
        success: false,
        message: `Cannot verify payment for a ${booking.status} booking`
      });
    }
    if (booking.status === 'completed' && booking.payment?.status !== 'paid') {
      return res.status(409).json({
        success: false,
        message: 'Cannot verify payment for a completed booking'
      });
    }

    if (booking.payment?.status === 'paid') {
      if (booking.payment.razorpayPaymentId && booking.payment.razorpayPaymentId !== razorpay_payment_id) {
        return res.status(409).json({ success: false, message: 'Booking is already paid with a different transaction' });
      }
      return res.json({
        success: true,
        message: 'Payment already verified and confirmed',
        booking
      });
    }

    // 4. Cryptographic Signature Validation
    const isMockOrder = isMockPaymentId(razorpay_order_id);
    let isValid = false;

    if (isMockOrder) {
      if (!isMockPaymentsAllowed()) {
        return res.status(400).json({ success: false, message: 'Mock payments are disabled in this environment' });
      }
      isValid = (razorpay_signature === 'mock_signature');
    } else {
      const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
      if (!keySecret) {
        return res.status(500).json({ success: false, message: 'Server payment configuration missing' });
      }

      const body = `${razorpay_order_id}|${razorpay_payment_id}`;
      const expectedSignature = crypto
        .createHmac('sha256', keySecret)
        .update(body)
        .digest('hex');

      isValid = safeTimingCompare(expectedSignature, razorpay_signature);
    }

    if (!isValid) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }

    // 5. Atomic confirmation and notifications
    const confirmedBooking = await confirmBookingPayment(booking, {
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      method: isMockOrder ? 'mock' : 'razorpay'
    });

    res.json({
      success: true,
      message: 'Payment verified and booking confirmed',
      booking: confirmedBooking
    });
  } catch (error) {
    const statusCode = error?.statusCode || 500;
    const message = error?.isConflict
      ? error.message
      : 'Payment verification failed';
    console.error('Payment verify error:', error?.message || error);
    res.status(statusCode).json({ success: false, message });
  }
};

/**
 * Production-Grade Razorpay Webhook Handler
 * - HMAC SHA-256 cryptographic signature validation
 * - Idempotency enforcement to eliminate duplicate transactions
 * - Handles payment.captured, order.paid, payment.failed, and refund.processed
 */
export const handleRazorpayWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

    // Only internal simulateWebhook sets req._isSimulatedWebhook (never trust req.body flags!)
    const isMock = isMockPaymentsAllowed() && req._isSimulatedWebhook === true;

    if (!isMock) {
      if (!secret) {
        console.error('⚠️ Razorpay Webhook Error: RAZORPAY_WEBHOOK_SECRET is not configured!');
        return res.status(500).json({ success: false, message: 'Webhook secret is not configured on server' });
      }
      // MUST use the original raw bytes — JSON.stringify re-serializes and can produce a different string,
      // causing HMAC mismatch. Reject the webhook if rawBody is unavailable.
      if (!req.rawBody && !isMockPaymentsAllowed()) {
        console.error('Razorpay Webhook: rawBody missing — cannot verify signature');
        return res.status(400).json({ success: false, message: 'Invalid webhook: raw payload unavailable' });
      }
      const rawPayload = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body);
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(rawPayload)
        .digest('hex');

      const isSignatureValid = Boolean(signature && safeTimingCompare(expectedSignature, signature));
      if (!isSignatureValid) {
        console.warn('⚠️ Razorpay Webhook: Invalid HMAC Signature received!');
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
      }
    }

    const event = req.body || {};
    const eventType = event.event;
    if (!eventType || typeof eventType !== 'string') {
      return res.status(400).json({ success: false, message: 'Missing webhook event type' });
    }

    // Razorpay standard header provides x-razorpay-event-id
    const eventId = req.headers['x-razorpay-event-id'] || event.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // 2. Idempotency Check: Atomically claim webhook event to prevent duplicate processing
    let log = null;
    if (mongoose.connection.readyState === 1 && typeof PaymentWebhookLog.findOneAndUpdate === 'function') {
      try {
        log = await PaymentWebhookLog.findOneAndUpdate(
          { eventId, status: { $ne: 'processed' } },
          {
            $setOnInsert: {
              eventId,
              event: eventType,
              signatureVerified: true,
              payload: event,
              status: 'received'
            }
          },
          { new: true, upsert: true }
        );
      } catch (claimErr) {
        if (claimErr?.code === 11000) {
          return res.status(200).json({
            success: true,
            duplicate: true,
            message: 'Event already processed'
          });
        }
        throw claimErr;
      }
      if (!log || log.status === 'processed') {
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: 'Event already processed'
        });
      }
    } else {
      const existingLog = await PaymentWebhookLog.findOne({ eventId });
      if (existingLog && existingLog.status === 'processed') {
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: 'Event already processed'
        });
      }
      log = existingLog || new PaymentWebhookLog({
        eventId,
        event: eventType,
        signatureVerified: true,
        payload: event,
        status: 'received'
      });
    }

    // 3. Process event according to Razorpay specification
    const paymentEntity = event.payload?.payment?.entity || {};
    const orderEntity = event.payload?.order?.entity || {};
    const refundEntity = event.payload?.refund?.entity || {};

    const orderId = paymentEntity.order_id || orderEntity.id;
    const paymentId = paymentEntity.id;
    const notes = paymentEntity.notes || orderEntity.notes || {};
    const bookingId = notes.bookingId;

    log.orderId = orderId;
    log.paymentId = paymentId;

    // Find the associated booking safely
    let booking = null;
    if (isValidObjectId(bookingId)) {
      booking = await Booking.findById(bookingId);
    }
    if (!booking && orderId) {
      booking = await Booking.findOne({ 'payment.razorpayOrderId': orderId });
    }

    if (booking) {
      log.bookingId = booking._id;
      if (!booking.payment) booking.payment = {};
    }

    switch (eventType) {
      case 'payment.captured':
      case 'order.paid': {
        if (booking) {
          const expectedCurrency = 'INR';
          const entityCurrency = paymentEntity.currency || orderEntity.currency;
          if (entityCurrency && String(entityCurrency).toUpperCase() !== expectedCurrency) {
            console.warn(`Webhook currency mismatch for booking ${booking._id}: expected ${expectedCurrency}, received ${entityCurrency}`);
            log.error = `Currency mismatch: expected ${expectedCurrency}, received ${entityCurrency}`;
            log.status = 'failed';
            await log.save();
            return res.status(400).json({ success: false, message: 'Payment currency mismatch' });
          }

          const expectedAmount = Math.round(Number(booking.pricing?.totalAmount || 0) * 100);
          const rawEntityAmount = paymentEntity.amount ?? orderEntity.amount_paid ?? orderEntity.amount;
          const hasAmount = rawEntityAmount !== undefined && rawEntityAmount !== null && rawEntityAmount !== '';
          const numericEntityAmount = Number(rawEntityAmount);
          if (
            (hasAmount && (!Number.isFinite(numericEntityAmount) || numericEntityAmount < expectedAmount)) ||
            (!hasAmount && eventType === 'order.paid' && expectedAmount > 0)
          ) {
            console.warn(`Webhook amount mismatch for booking ${booking._id}: expected ${expectedAmount}, received ${rawEntityAmount}`);
            log.error = `Amount mismatch: expected ${expectedAmount}, received ${rawEntityAmount}`;
            log.status = 'failed';
            await log.save();
            return res.status(400).json({ success: false, message: 'Payment amount mismatch' });
          }

          if (
            ['cancelled', 'rejected'].includes(booking.status) ||
            (booking.status === 'completed' && booking.payment.status !== 'paid')
          ) {
            // Do not resurrect/reopen a cancelled, rejected, or unpaid completed booking; queue/initiate refund and acknowledge webhook
            if (paymentId) booking.payment.razorpayPaymentId = paymentId;
            booking.payment.webhookVerified = true;
            booking.payment.webhookReceivedAt = new Date();
            if (booking.payment.status !== 'refunded') {
              await initiateRazorpayRefund(booking, {
                amount: booking.pricing?.totalAmount || 0,
                reason: `Late payment capture on ${booking.status} booking`
              });
            }
            await booking.save();
            log.error = `Booking was already ${booking.status}; refund initiated/queued`;
            break;
          }

          try {
            await confirmBookingPayment(booking, {
              razorpayPaymentId: paymentId,
              method: paymentEntity.method || 'razorpay',
              webhookVerified: true
            });
          } catch (confirmErr) {
            if (confirmErr?.isConflict) {
              // Conflict already transitioned booking to cancelled + refund_pending; acknowledge with 200 to prevent retries
              log.error = confirmErr.message;
            } else {
              throw confirmErr;
            }
          }
        }
        break;
      }

      case 'payment.failed': {
        // Never downgrade a booking that has already been paid or refunded (out-of-order webhook safety)
        if (booking && !['paid', 'refund_pending', 'refunded'].includes(booking.payment.status)) {
          booking.payment.status = 'failed';
          booking.payment.failureReason = paymentEntity.error_description || paymentEntity.error_reason || 'Payment failed';
          await booking.save();
        }
        break;
      }

      case 'refund.processed': {
        if (booking) {
          booking.payment.status = 'refunded';
          booking.payment.refundId = refundEntity.id || paymentEntity.refund_id || booking.payment.refundId;
          if (
            refundEntity.amount !== null &&
            refundEntity.amount !== undefined &&
            refundEntity.amount !== '' &&
            Number.isFinite(Number(refundEntity.amount))
          ) {
            booking.payment.refundAmount = Math.round(Number(refundEntity.amount) / 100);
          }
          booking.payment.refundedAt = new Date();
          booking.payment.payoutStatus = 'not_applicable';
          if (booking.status !== 'rejected') {
            booking.status = 'cancelled';
          }
          await booking.save();
        }
        break;
      }

      case 'refund.created': {
        if (booking) {
          if (booking.payment.status !== 'refunded') {
            booking.payment.status = 'refund_pending';
          }
          booking.payment.refundId = refundEntity.id || paymentEntity.refund_id || booking.payment.refundId;
          if (
            refundEntity.amount !== null &&
            refundEntity.amount !== undefined &&
            refundEntity.amount !== '' &&
            Number.isFinite(Number(refundEntity.amount))
          ) {
            booking.payment.refundAmount = Math.round(Number(refundEntity.amount) / 100);
          }
          booking.payment.payoutStatus = 'not_applicable';
          await booking.save();
        }
        break;
      }

      default:
        console.log(`Razorpay Webhook: Unhandled event type ${eventType}`);
    }

    log.status = 'processed';
    log.processedAt = new Date();
    await log.save();

    res.status(200).json({
      success: true,
      message: `Webhook ${eventType} processed successfully`,
      eventId,
      bookingId: booking?._id
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(200).json({ success: true, duplicate: true, message: 'Event already processed' });
    }
    console.error('Razorpay Webhook Error:', error);
    res.status(500).json({ success: false, message: 'Internal webhook processing error' });
  }
};

/**
 * Developer & Demo Webhook Simulator
 * Strictly permitted when ALLOW_MOCK_PAYMENTS is true and user is authorized
 */
export const simulateWebhook = async (req, res) => {
  try {
    if (!isMockPaymentsAllowed()) {
      return res.status(403).json({ success: false, message: 'Webhook simulation is disabled in this environment' });
    }

    const { bookingId, eventType = 'payment.captured' } = req.body || {};
    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required' });
    }

    const booking = await Booking.findById(bookingId).populate('property');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Must be the guest or admin
    if (booking.guest.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized for this booking' });
    }

    const mockEventId = `sim_evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const mockPaymentId = `pay_webhook_${Date.now()}`;
    const orderId = booking.payment?.razorpayOrderId || `order_sim_${Date.now()}`;

    req.body = {
      id: mockEventId,
      entity: 'event',
      event: eventType,
      contains: ['payment'],
      payload: {
        payment: {
          entity: {
            id: mockPaymentId,
            order_id: orderId,
            amount: Math.round(Number(booking.pricing?.totalAmount || 0) * 100),
            currency: 'INR',
            status: eventType === 'payment.failed' ? 'failed' : 'captured',
            method: 'upi',
            notes: {
              bookingId: booking._id.toString(),
              propertyTitle: booking.property?.title
            }
          }
        }
      }
    };
    req._isSimulatedWebhook = true;

    return handleRazorpayWebhook(req, res);
  } catch (error) {
    console.error('Webhook simulation error:', error);
    res.status(500).json({ success: false, message: 'Webhook simulation failed' });
  }
};

/**
 * Get Host Payout Summary & Breakdown
 */
export const getHostPayouts = async (req, res) => {
  try {
    const bookingFilter = {
      ...(req.user.role === 'admin' ? {} : { host: req.user._id }),
      $or: [
        { status: { $in: ['confirmed', 'completed'] } },
        { 'payment.status': { $in: ['paid', 'refund_pending', 'refunded'] } }
      ]
    };
    const [hostUser, bookings] = await Promise.all([
      User.findById(req.user._id).select('hostVerified hostVerifiedAt payoutDetails'),
      Booking.find(bookingFilter)
        .populate('property', 'title location.city')
        .populate('guest', 'name email')
        .sort({ createdAt: -1 })
        .lean()
    ]);

    let grossEarnings = 0;
    let pendingPayouts = 0;
    let processingPayouts = 0;
    let paidPayouts = 0;
    let refundAdjustments = 0;

    const entries = bookings.map((b) => {
      const total = Number(b.pricing?.totalAmount || 0);
      const refundAmt = Number(b.payment?.refundAmount || b.cancellation?.refundAmount || 0);
      const payStatus = b.payment?.status || 'pending';
      const payoutStatus =
        ['refund_pending', 'refunded'].includes(payStatus) || b.status === 'cancelled'
          ? 'not_applicable'
          : (b.payment?.payoutStatus || 'pending');

      if (b.status === 'confirmed' || b.status === 'completed') {
        grossEarnings += total;
        if (payoutStatus === 'paid') paidPayouts += total;
        else if (payoutStatus === 'processing') processingPayouts += total;
        else pendingPayouts += total;
      }
      if (refundAmt > 0) {
        refundAdjustments += refundAmt;
      }

      return {
        _id: b._id,
        property: b.property,
        guest: b.guest,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        bookingStatus: b.status,
        paymentStatus: payStatus,
        payoutStatus,
        totalAmount: total,
        refundAmount: refundAmt,
        paidAt: b.payment?.paidAt || null,
        razorpayPaymentId: b.payment?.razorpayPaymentId || ''
      };
    });

    const pd = hostUser?.payoutDetails || {};
    res.json({
      success: true,
      summary: {
        grossEarnings,
        pendingPayouts,
        processingPayouts,
        paidPayouts,
        refundAdjustments,
        netEarnings: grossEarnings
      },
      hostVerified: Boolean(hostUser?.hostVerified),
      payoutDetails: {
        method: pd.method || '',
        accountHolderName: pd.accountHolderName || '',
        bankName: pd.bankName || '',
        accountNumberLast4: pd.accountNumberLast4 || '',
        ifscCode: pd.ifscCode || '',
        upiId: pd.upiId || '',
        updatedAt: pd.updatedAt || null
      },
      entries
    });
  } catch (error) {
    console.error('Host payouts error:', error);
    res.status(500).json({ success: false, message: 'Failed to load payout summary' });
  }
};

/**
 * Get Webhook Audit Logs for a Booking
 * Enforces authorization checks
 */
export const getWebhookAuditLogs = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const userId = req.user._id.toString();
    const isGuest = booking.guest?.toString() === userId;
    const isHost = booking.host?.toString() === userId;
    if (!isGuest && !isHost && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to view webhook audit logs for this booking' });
    }

    let query = PaymentWebhookLog.find({ bookingId });
    if (req.user.role !== 'admin' && typeof query?.select === 'function') {
      query = query.select('eventId event orderId paymentId bookingId status signatureVerified error processedAt createdAt');
    }
    const logs = await query
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({ success: true, logs });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch webhook audit logs' });
  }
};

export const getPaymentStatus = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    const userId = req.user._id.toString();
    const isGuest = booking.guest?.toString() === userId;
    const isHost = booking.host?.toString() === userId;
    if (!isGuest && !isHost && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const rawPayment = booking.payment?.toObject ? booking.payment.toObject() : { ...(booking.payment || {}) };
    if (req.user.role !== 'admin') {
      delete rawPayment.razorpaySignature;
      delete rawPayment.idempotencyKey;
    }
    res.json({ success: true, payment: rawPayment, status: booking.status });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to get payment status' });
  }
};

/**
 * Record client-side Razorpay payment.failed reason on a pending booking
 * Never downgrades already-paid, confirmed, cancelled, or refunded bookings.
 */
export const recordPaymentFailure = async (req, res) => {
  try {
    const { bookingId, razorpay_order_id, reason, description } = req.body || {};
    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (booking.guest?.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized for this booking' });
    }

    if (!booking.payment) booking.payment = {};
    if (
      booking.status !== 'pending' ||
      ['paid', 'refund_pending', 'refunded'].includes(booking.payment.status)
    ) {
      return res.json({ success: true, booking, ignored: true });
    }

    if (razorpay_order_id && booking.payment.razorpayOrderId && booking.payment.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ success: false, message: 'Order ID does not match this booking' });
    }

    const rawReason = String(description || reason || 'Payment failed').trim().slice(0, 300);
    booking.payment.status = 'failed';
    booking.payment.failureReason = rawReason || 'Payment failed';
    await booking.save();

    res.json({ success: true, booking });
  } catch (error) {
    console.error('Record payment failure error:', error);
    res.status(500).json({ success: false, message: 'Failed to record payment failure' });
  }
};
