import { parseAmenitiesParam, ALLOWED_PROPERTY_TYPES } from '../validators/propertyValidator.js';

export const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const buildPropertyQuery = ({
  search,
  city,
  propertyType,
  minPrice,
  maxPrice,
  bedrooms,
  bathrooms,
  maxGuests,
  amenities,
  lat,
  lng,
  radius = 50
} = {}) => {
  const query = {
    isAvailable: true,
    $and: [
      { $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }
    ]
  };

  if (search && search.trim()) {
    const escaped = escapeRegex(search.trim());
    query.$and.push({
      $or: [
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
        { 'location.city': { $regex: escaped, $options: 'i' } },
        { 'location.address': { $regex: escaped, $options: 'i' } }
      ]
    });
  }

  if (city && city.trim()) {
    const escapedCity = escapeRegex(city.trim());
    query.$and.push({
      $or: [
        { 'location.city': { $regex: escapedCity, $options: 'i' } },
        { 'location.state': { $regex: escapedCity, $options: 'i' } }
      ]
    });
  }

  if (propertyType && propertyType !== 'all') {
    if (typeof propertyType === 'string') {
      const normalizedType = propertyType.trim().toLowerCase();
      if (ALLOWED_PROPERTY_TYPES.has(normalizedType)) {
        query.propertyType = normalizedType;
      } else {
        query.propertyType = '__invalid__';
      }
    } else {
      query.propertyType = '__invalid__';
    }
  }

  const parseFinite = (raw) => {
    if (raw === undefined || raw === null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const minP = parseFinite(minPrice);
  const maxP = parseFinite(maxPrice);
  if (minP !== null || maxP !== null) {
    query.price = {};
    if (minP !== null) query.price.$gte = minP;
    if (maxP !== null) query.price.$lte = maxP;
  }

  const minBed = parseFinite(bedrooms);
  const minBath = parseFinite(bathrooms);
  const minGuests = parseFinite(maxGuests);
  if (minBed !== null) query.bedrooms = { $gte: minBed };
  if (minBath !== null) query.bathrooms = { $gte: minBath };
  if (minGuests !== null) query.maxGuests = { $gte: minGuests };

  const amenityList = parseAmenitiesParam(amenities);
  if (amenityList.length > 0) {
    query.amenities = { $all: amenityList };
  }

  if (lat !== undefined && lat !== '' && lng !== undefined && lng !== '') {
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180
    ) {
      const rawRadius = Number(radius);
      const radiusInKm = Number.isFinite(rawRadius) && rawRadius > 0 ? Math.min(rawRadius, 500) : 50;
      const radiusInRadians = radiusInKm / 6378.1;
      query['location.geo'] = {
        $geoWithin: {
          $centerSphere: [[parsedLng, parsedLat], radiusInRadians]
        }
      };
    }
  }

  return query;
};

export const getPropertySortOption = (sort = 'newest') => {
  if (sort === 'price_low') return { price: 1 };
  if (sort === 'price_high') return { price: -1 };
  if (sort === 'rating') return { 'rating.average': -1 };
  return { createdAt: -1 };
};
