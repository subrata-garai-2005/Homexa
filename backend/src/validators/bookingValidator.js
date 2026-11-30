export const validateAvailabilityDates = (checkIn, checkOut) => {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    return { valid: false, message: 'Invalid check-in or check-out date' };
  }
  return { valid: true, start, end };
};

export const validateCreateBookingDates = (checkIn, checkOut) => {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { valid: false, message: 'Invalid check-in or check-out date' };
  }

  // Normalize start to midnight so same-day check-in is not rejected due to time-of-day offset
  start.setHours(0, 0, 0, 0);
  if (start < today) {
    return { valid: false, message: 'Check-in date cannot be in the past' };
  }
  if (end <= start) {
    return { valid: false, message: 'Check-out date must be after check-in' };
  }

  return { valid: true, start, end };
};
