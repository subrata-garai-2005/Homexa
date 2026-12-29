export const ALLOWED_PROPERTY_TYPES = new Set([
  'apartment',
  'house',
  'villa',
  'cabin',
  'beachfront',
  'countryside',
  'luxury',
  'budget',
  'unique'
]);

export const ALLOWED_AMENITIES = new Set([
  'wifi', 'kitchen', 'washer', 'dryer', 'ac', 'heating', 'tv', 'pool',
  'gym', 'parking', 'elevator', 'workspace', 'pets', 'smoking',
  'breakfast', 'beach_access', 'fireplace', 'bbq'
]);

export const parseAmenitiesParam = (amenities) => {
  const rawList = Array.isArray(amenities)
    ? amenities
    : (typeof amenities === 'string' ? amenities.split(',') : []);
  return rawList
    .filter((a) => typeof a === 'string')
    .map((a) => a.trim().toLowerCase())
    .filter((a) => ALLOWED_AMENITIES.has(a));
};

export const parsePaginationParams = (page = 1, limit = 12) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (pageNum - 1) * limitNum;
  return { pageNum, limitNum, skip };
};
