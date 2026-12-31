import Booking from '../models/Booking.js';
import { normalizeToUtcMidnight } from '../validators/bookingValidator.js';

export const calculatePricing = (rate, checkIn, checkOut, priceUnit = 'night') => {
  const start = normalizeToUtcMidnight(checkIn) || new Date(checkIn);
  const end = normalizeToUtcMidnight(checkOut) || new Date(checkOut);
  const diffMs = end.getTime() - start.getTime();
  const nights = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));

  let subtotal = 0;
  if (priceUnit === 'month') {
    const dailyProrated = rate / 30;
    subtotal = Math.round(dailyProrated * nights);
  } else {
    subtotal = rate * nights;
  }

  const cleaningFee = 0;
  const serviceFee = 0;
  const taxes = 0;
  const totalAmount = subtotal + cleaningFee + serviceFee + taxes;
  return { nights, subtotal, cleaningFee, serviceFee, taxes, totalAmount };
};

// Auto-expire stale pending bookings older than 30 minutes
export const expireStalePendingBookings = async (propertyId) => {
  const PENDING_EXPIRY_MS = 30 * 60 * 1000;
  const cutoff = new Date(Date.now() - PENDING_EXPIRY_MS);

  const query = {
    status: 'pending',
    'payment.status': { $ne: 'paid' },
    createdAt: { $lt: cutoff }
  };
  if (propertyId) {
    query.property = propertyId;
  }

  const expired = await Booking.updateMany(query, {
    $set: {
      status: 'cancelled',
      'cancellation.cancelledAt': new Date(),
      'cancellation.reason': 'Auto-expired: payment not completed within 30 minutes'
    }
  });

  if (expired.modifiedCount > 0) {
    console.log(`🧹 Auto-expired ${expired.modifiedCount} stale pending booking(s)`);
  }
};

// Auto-complete confirmed bookings whose checkout date has passed
export const markPastBookingsCompleted = async () => {
  await Booking.updateMany(
    {
      status: 'confirmed',
      checkOut: { $lt: new Date() }
    },
    {
      $set: { status: 'completed' }
    }
  );
};
