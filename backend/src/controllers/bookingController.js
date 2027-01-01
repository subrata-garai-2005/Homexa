import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Property from '../models/Property.js';
import { sendBookingCancellationEmail } from '../utils/mailTemplates.js';
import {
  calculatePricing,
  expireStalePendingBookings,
  markPastBookingsCompleted
} from '../services/bookingService.js';
import { initiateRazorpayRefund } from '../services/paymentService.js';
import { validateAvailabilityDates, validateCreateBookingDates } from '../validators/bookingValidator.js';

export { calculatePricing };

const computeRefundAmount = (booking, { isHost, isAdmin }) => {
  if (booking.payment?.status !== 'paid') return 0;
  if (isHost || isAdmin) {
    return Number(booking.pricing?.totalAmount || 0);
  }
  const daysUntilCheckIn = Math.ceil((new Date(booking.checkIn) - new Date()) / (1000 * 60 * 60 * 24));
  if (daysUntilCheckIn >= 7) {
    return Math.round(Number(booking.pricing?.totalAmount || 0) * 0.9);
  }
  if (daysUntilCheckIn >= 2) {
    return Math.round(Number(booking.pricing?.totalAmount || 0) * 0.5);
  }
  return 0;
};

export const checkAvailability = async (req, res) => {
  try {
    const { propertyId, checkIn, checkOut } = req.query;
    if (!propertyId || !checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Missing parameters' });
    }
    if (!mongoose.Types.ObjectId.isValid(String(propertyId))) {
      return res.status(400).json({ success: false, message: 'Invalid property ID' });
    }

    const dateCheck = validateAvailabilityDates(checkIn, checkOut);
    if (!dateCheck.valid) {
      return res.status(400).json({ success: false, message: dateCheck.message });
    }
    const { start, end } = dateCheck;

    // Clean up stale pending bookings first
    await expireStalePendingBookings(propertyId);

    const overlapping = await Booking.find({
      property: propertyId,
      status: { $in: ['confirmed', 'pending'] },
      $or: [
        { checkIn: { $lt: end }, checkOut: { $gt: start } }
      ]
    });

    res.json({ success: true, available: overlapping.length === 0, conflictingBookings: overlapping.length });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Availability check failed' });
  }
};

// Public: returns only date ranges (no guest data) of active bookings, for calendar blocking
export const getBookedDates = async (req, res) => {
  try {
    const { propertyId } = req.params;
    await expireStalePendingBookings(propertyId);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const bookings = await Booking.find({
      property: propertyId,
      status: { $in: ['confirmed', 'pending'] },
      checkOut: { $gt: today }
    })
      .select('checkIn checkOut -_id')
      .sort({ checkIn: 1 })
      .lean();

    res.json({
      success: true,
      ranges: bookings.map(b => ({ checkIn: b.checkIn, checkOut: b.checkOut }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch booked dates' });
  }
};

export const createBooking = async (req, res) => {
  try {
    const { propertyId, checkIn, checkOut, guests, specialRequests } = req.body;

    if (!propertyId || !checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Property, checkIn and checkOut required' });
    }
    if (!mongoose.Types.ObjectId.isValid(String(propertyId))) {
      return res.status(400).json({ success: false, message: 'Invalid property ID' });
    }

    const dateCheck = validateCreateBookingDates(checkIn, checkOut);
    if (!dateCheck.valid) {
      return res.status(400).json({ success: false, message: dateCheck.message });
    }
    const { start, end } = dateCheck;

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (!property.isAvailable) {
      return res.status(400).json({ success: false, message: 'Property is currently unavailable for booking' });
    }

    if (property.approvalStatus && property.approvalStatus !== 'approved') {
      return res.status(400).json({ success: false, message: 'Property is not currently approved for booking' });
    }

    const parseCount = (val, fallback, min, max, label) => {
      if (val === undefined || val === null || val === '') return { ok: true, value: fallback };
      if (typeof val !== 'number' || !Number.isInteger(val) || val < min || val > max) {
        return { ok: false, message: `${label} must be a whole number between ${min} and ${max}` };
      }
      return { ok: true, value: val };
    };

    if (guests !== undefined && (guests === null || typeof guests !== 'object' || Array.isArray(guests))) {
      return res.status(400).json({ success: false, message: 'Invalid guests payload' });
    }
    const adultsParsed = parseCount(guests?.adults, 1, 1, 20, 'Adults');
    const childrenParsed = parseCount(guests?.children, 0, 0, 20, 'Children');
    const infantsParsed = parseCount(guests?.infants, 0, 0, 10, 'Infants');
    const petsParsed = parseCount(guests?.pets, 0, 0, 5, 'Pets');
    for (const p of [adultsParsed, childrenParsed, infantsParsed, petsParsed]) {
      if (!p.ok) return res.status(400).json({ success: false, message: p.message });
    }

    const totalGuests = adultsParsed.value + childrenParsed.value;
    if (totalGuests > property.maxGuests) {
      return res.status(400).json({ success: false, message: `Maximum ${property.maxGuests} guests allowed` });
    }

    // Clean up stale pending bookings first
    await expireStalePendingBookings(propertyId);

    // Block duplicate active bookings by the same user for the same property
    const existingActiveBooking = await Booking.findOne({
      property: propertyId,
      guest: req.user._id,
      status: { $in: ['pending', 'confirmed'] }
    });

    if (existingActiveBooking) {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_BOOKED',
        message: 'Already booked',
        bookingId: existingActiveBooking._id
      });
    }

    // Check overlapping bookings
    const overlapping = await Booking.find({
      property: propertyId,
      status: { $in: ['confirmed', 'pending'] },
      $or: [
        { checkIn: { $lt: end }, checkOut: { $gt: start } }
      ]
    });

    if (overlapping.length > 0) {
      return res.status(400).json({ success: false, message: 'Property not available for selected dates' });
    }

    const pricing = calculatePricing(property.price, start, end, property.priceUnit);

    const booking = await Booking.create({
      property: propertyId,
      guest: req.user._id,
      host: property.host,
      checkIn: start,
      checkOut: end,
      guests: {
        adults: adultsParsed.value,
        children: childrenParsed.value,
        infants: infantsParsed.value,
        pets: petsParsed.value
      },
      totalGuests,
      pricing: {
        nightlyRate: property.price,
        ...pricing
      },
      specialRequests: typeof specialRequests === 'string' ? specialRequests.slice(0, 500) : '',
      status: 'pending'
    });

    const populated = await booking.populate([
      { path: 'property', select: 'title location images price priceUnit propertyType' },
      { path: 'guest', select: 'name email avatar' },
      { path: 'host', select: 'name email avatar' }
    ]);

    res.status(201).json({ success: true, message: 'Booking created', booking: populated, pricing });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_BOOKED',
        message: 'Already booked'
      });
    }
    console.error('Create booking error:', error);
    res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === 'production' ? 'Failed to create booking' : (error.message || 'Failed to create booking')
    });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    await markPastBookingsCompleted();
    await expireStalePendingBookings();

    const bookings = await Booking.find({ guest: req.user._id })
      .populate('property', 'title location images price priceUnit propertyType')
      .populate('host', 'name avatar')
      .sort({ createdAt: -1 });

    res.json({ success: true, bookings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch bookings' });
  }
};

export const getHostBookings = async (req, res) => {
  try {
    await markPastBookingsCompleted();

    const filter = req.user.role === 'admin' ? {} : { host: req.user._id };
    const bookings = await Booking.find(filter)
      .populate('property', 'title location images price priceUnit')
      .populate('guest', 'name avatar email')
      .sort({ createdAt: -1 });

    res.json({ success: true, bookings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch host bookings' });
  }
};

export const getBookingById = async (req, res) => {
  try {
    await markPastBookingsCompleted();

    const booking = await Booking.findById(req.params.id)
      .populate('property')
      .populate('guest', 'name avatar email phone')
      .populate('host', 'name avatar email phone');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const guestId = booking.guest?._id?.toString() || booking.guest?.toString();
    const hostId = booking.host?._id?.toString() || booking.host?.toString();
    const userId = req.user._id.toString();

    if (guestId !== userId && hostId !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to view this booking' });
    }

    res.json({ success: true, booking });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch booking' });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isHost = booking.host?.toString() === req.user._id.toString();
    const isGuest = booking.guest?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isHost && !isGuest && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Security: Only payment gateways/webhook can confirm bookings and mark paid.
    // Host/admin can cancel/decline a booking or complete a confirmed booking.
    const allowedStatuses = ['cancelled', 'completed'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status update. Bookings can only be confirmed upon successful payment.'
      });
    }

    let refundResult = null;
    if (status === 'completed') {
      if (!isHost && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Only the host or an admin can mark a booking as completed' });
      }
      if (booking.status !== 'confirmed') {
        return res.status(400).json({ success: false, message: 'Only confirmed bookings can be marked completed' });
      }
      booking.status = 'completed';
    } else if (status === 'cancelled') {
      if (booking.status === 'cancelled' || booking.status === 'rejected') {
        return res.status(400).json({ success: false, message: `Booking is already ${booking.status}` });
      }
      if (booking.status === 'completed') {
        return res.status(400).json({ success: false, message: 'Cannot cancel a completed stay' });
      }
      if (booking.status === 'confirmed' && isGuest && !isHost && !isAdmin && new Date(booking.checkIn) < new Date()) {
        return res.status(400).json({ success: false, message: 'Cannot cancel after check-in has started' });
      }

      const refundAmount = computeRefundAmount(booking, { isHost, isAdmin });
      const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 500)
        : (isHost ? 'Cancelled by host' : 'Cancelled by user');
      booking.status = 'cancelled';
      booking.cancellation = {
        cancelledAt: new Date(),
        cancelledBy: req.user._id,
        reason,
        refundAmount
      };
      if (booking.payment?.status === 'paid') {
        refundResult = await initiateRazorpayRefund(booking, {
          amount: refundAmount,
          reason: booking.cancellation.reason
        });
      }
    }

    await booking.save();

    const populated = await booking.populate([
      { path: 'property', select: 'title location images price' },
      { path: 'guest', select: 'name email avatar notificationPrefs' },
      { path: 'host', select: 'name email avatar notificationPrefs' }
    ]);

    if (status === 'cancelled') {
      const cancelRefund = populated.cancellation?.refundAmount || 0;
      const tasks = [];
      if (populated.guest && populated.guest.notificationPrefs?.emailBookings !== false) {
        tasks.push(sendBookingCancellationEmail(populated, populated.guest, populated.property, cancelRefund));
      }
      if (populated.host && populated.host.notificationPrefs?.emailBookings !== false) {
        tasks.push(sendBookingCancellationEmail(populated, populated.host, populated.property, cancelRefund));
      }
      if (tasks.length) {
        await Promise.allSettled(tasks);
      }
    }

    res.json({
      success: true,
      message: `Booking updated to ${status}`,
      booking: populated,
      refund: refundResult
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update booking' });
  }
};

export const respondToBooking = async (req, res) => {
  try {
    const { action, note } = req.body || {};
    const normalizedAction = String(action || '').trim().toLowerCase();

    if (normalizedAction !== 'accept' && normalizedAction !== 'reject') {
      return res.status(400).json({
        success: false,
        message: 'Action must be either "accept" or "reject".'
      });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isHost = booking.host?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isHost && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to respond to this booking'
      });
    }

    if (['cancelled', 'completed', 'rejected'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot ${normalizedAction} a booking that is already ${booking.status}.`
      });
    }

    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 500) : '';
    let refundResult = null;

    if (normalizedAction === 'accept') {
      booking.hostDecision = {
        status: 'accepted',
        decidedAt: new Date(),
        decidedBy: req.user._id,
        note: cleanNote
      };
    } else {
      const reason = cleanNote || (isAdmin ? 'Rejected by admin' : 'Rejected by host');
      const refundAmount = computeRefundAmount(booking, { isHost: true, isAdmin });
      booking.status = 'rejected';
      booking.hostDecision = {
        status: 'rejected',
        decidedAt: new Date(),
        decidedBy: req.user._id,
        note: reason
      };
      booking.cancellation = {
        cancelledAt: new Date(),
        cancelledBy: req.user._id,
        reason,
        refundAmount
      };
      if (booking.payment?.status === 'paid') {
        refundResult = await initiateRazorpayRefund(booking, { amount: refundAmount, reason });
      } else if (booking.payment) {
        booking.payment.payoutStatus = 'not_applicable';
      }
    }

    await booking.save();

    const populated = await booking.populate([
      { path: 'property', select: 'title location images price priceUnit propertyType' },
      { path: 'guest', select: 'name email avatar notificationPrefs' },
      { path: 'host', select: 'name email avatar notificationPrefs' }
    ]);

    if (normalizedAction === 'reject') {
      const cancelRefund = populated.cancellation?.refundAmount || 0;
      const tasks = [];
      if (populated.guest && populated.guest.notificationPrefs?.emailBookings !== false) {
        tasks.push(sendBookingCancellationEmail(populated, populated.guest, populated.property, cancelRefund));
      }
      if (populated.host && populated.host.notificationPrefs?.emailBookings !== false) {
        tasks.push(sendBookingCancellationEmail(populated, populated.host, populated.property, cancelRefund));
      }
      if (tasks.length) {
        await Promise.allSettled(tasks);
      }
    }

    return res.json({
      success: true,
      message: normalizedAction === 'accept' ? 'Booking request accepted' : 'Booking request rejected',
      booking: populated,
      refund: refundResult
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to respond to booking' });
  }
};

export const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const guestId = booking.guest?.toString();
    const hostId = booking.host?.toString();
    const userId = req.user._id.toString();
    const isGuest = guestId === userId;
    const isHost = hostId === userId;
    const isAdmin = req.user.role === 'admin';

    if (!isGuest && !isHost && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this booking' });
    }

    if (booking.status === 'cancelled' || booking.status === 'rejected') {
      return res.status(400).json({ success: false, message: `Booking is already ${booking.status}` });
    }
    if (booking.status === 'completed') {
      return res.status(400).json({ success: false, message: 'Cannot cancel a completed stay' });
    }

    // Prevent accidental cancellation if a modal dismiss arrives right after webhook/payment confirmation
    if (
      req.body?.reason === 'Payment cancelled by user' &&
      (booking.status === 'confirmed' || booking.payment?.status === 'paid')
    ) {
      return res.status(409).json({
        success: false,
        message: 'Payment has already been confirmed for this booking.'
      });
    }

    // If booking is confirmed and checkIn has already passed
    if (booking.status === 'confirmed' && isGuest && !isHost && !isAdmin && new Date(booking.checkIn) < new Date()) {
      return res.status(400).json({ success: false, message: 'Cannot cancel after check-in has started' });
    }

    const refundAmount = computeRefundAmount(booking, { isHost, isAdmin });
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 500)
      : (isHost ? 'Cancelled by host' : 'Cancelled by user');

    booking.status = 'cancelled';
    booking.cancellation = {
      cancelledAt: new Date(),
      cancelledBy: req.user._id,
      reason,
      refundAmount
    };
    let refundResult = null;
    if (booking.payment?.status === 'paid') {
      refundResult = await initiateRazorpayRefund(booking, { amount: refundAmount, reason });
    } else if (booking.payment) {
      booking.payment.payoutStatus = 'not_applicable';
    }

    await booking.save();

    // Populate booking before returning so frontend doesn't lose property/host details
    const populated = await booking.populate([
      { path: 'property', select: 'title location images price priceUnit propertyType' },
      { path: 'guest', select: 'name email avatar notificationPrefs' },
      { path: 'host', select: 'name email avatar notificationPrefs' }
    ]);

    const tasks = [];
    if (populated.guest && populated.guest.notificationPrefs?.emailBookings !== false) {
      tasks.push(sendBookingCancellationEmail(populated, populated.guest, populated.property, refundAmount));
    }
    if (populated.host && populated.host.notificationPrefs?.emailBookings !== false) {
      tasks.push(sendBookingCancellationEmail(populated, populated.host, populated.property, refundAmount));
    }
    if (tasks.length) {
      await Promise.allSettled(tasks);
    }

    res.json({ success: true, message: 'Booking cancelled', booking: populated, refundAmount, refund: refundResult });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to cancel booking' });
  }
};
