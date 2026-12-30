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

  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
  }

  if (bedrooms) query.bedrooms = { $gte: Number(bedrooms) };
  if (bathrooms) query.bathrooms = { $gte: Number(bathrooms) };
  if (maxGuests) query.maxGuests = { $gte: Number(maxGuests) };

  const amenityList = parseAmenitiesParam(amenities);
  if (amenityList.length > 0) {
    query.amenities = { $all: amenityList };
  }

  if (lat && lng) {
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
      const radiusInKm = parseFloat(radius) || 50;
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
