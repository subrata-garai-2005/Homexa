const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const normalizeToUtcMidnight = (value) => {
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object' && !(value instanceof Date)) {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const match = DATE_ONLY_RE.exec(trimmed);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const utcDate = new Date(Date.UTC(year, month - 1, day));
      if (
        utcDate.getUTCFullYear() !== year ||
        utcDate.getUTCMonth() !== month - 1 ||
        utcDate.getUTCDate() !== day
      ) {
        return null;
      }
      return utcDate;
    }
  }
  const parsed = new Date(value);
  if (isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
};

export const validateAvailabilityDates = (checkIn, checkOut) => {
  const start = normalizeToUtcMidnight(checkIn);
  const end = normalizeToUtcMidnight(checkOut);
  if (!start || !end || end <= start) {
    return { valid: false, message: 'Invalid check-in or check-out date' };
  }
  return { valid: true, start, end };
};

export const validateCreateBookingDates = (checkIn, checkOut) => {
  const start = normalizeToUtcMidnight(checkIn);
  const end = normalizeToUtcMidnight(checkOut);
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (!start || !end) {
    return { valid: false, message: 'Invalid check-in or check-out date' };
  }

  if (start < today) {
    return { valid: false, message: 'Check-in date cannot be in the past' };
  }
  if (end <= start) {
    return { valid: false, message: 'Check-out date must be after check-in' };
  }

  return { valid: true, start, end };
};
