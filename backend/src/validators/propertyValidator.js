export const parseAmenitiesParam = (amenities) => {
  if (!amenities) return [];
  if (Array.isArray(amenities)) {
    return amenities.filter(Boolean);
  }
  if (typeof amenities === 'string') {
    return amenities.split(',').map((a) => a.trim()).filter(Boolean);
  }
  return [];
};

export const parsePaginationParams = (page = 1, limit = 12) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (pageNum - 1) * limitNum;
  return { pageNum, limitNum, skip };
};
