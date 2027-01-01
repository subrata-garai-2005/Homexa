import mongoose from 'mongoose';
import Property from '../models/Property.js';
import Booking from '../models/Booking.js';
import { uploadToImageKit, deleteFromImageKit } from '../config/imagekit.js';
import { ensureDBConnected, withReadRetry } from '../config/db.js';
import { buildPropertyQuery, getPropertySortOption } from '../services/propertyService.js';
import { parsePaginationParams } from '../validators/propertyValidator.js';
import {
  MAX_PROPERTY_IMAGES,
  sanitizePropertyImagesInput,
  validateImageUrl
} from '../validators/mediaValidator.js';

export const getProperties = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
      const ok = await ensureDBConnected();
      if (!ok) {
        return res.status(503).json({ success: false, message: 'Database is currently unavailable' });
      }
    }
    const { sort = 'newest', page = 1, limit = 12 } = req.query;

    const query = buildPropertyQuery(req.query);
    const sortOption = getPropertySortOption(sort);
    const { pageNum, limitNum, skip } = parsePaginationParams(page, limit);

    const [properties, total] = await withReadRetry(() =>
      Promise.all([
        Property.find(query)
          .populate('host', 'name avatar')
          .sort(sortOption)
          .skip(skip)
          .limit(limitNum)
          .lean(),
        Property.countDocuments(query)
      ])
    );

    if (!req.headers.authorization) {
      res.set('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=600');
    }

    res.json({
      success: true,
      properties,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        limit: limitNum
      }
    });
  } catch (error) {
    console.error('Get properties error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch properties' });
  }
};

export const getPropertyById = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
      const ok = await ensureDBConnected();
      if (!ok) {
        return res.status(503).json({ success: false, message: 'Database is currently unavailable' });
      }
    }
    const property = await withReadRetry(() =>
      Property.findById(req.params.id)
        .populate('host', 'name avatar bio isHost hostVerified')
        .populate('reviews.user', 'name avatar')
    );

    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.approvalStatus && property.approvalStatus !== 'approved') {
      const ownerId = (property.host?._id || property.host)?.toString();
      const requesterId = req.user?._id?.toString();
      const isAllowed = Boolean(req.user && (req.user.role === 'admin' || (ownerId && ownerId === requesterId)));
      if (!isAllowed) {
        return res.status(404).json({ success: false, message: 'Property not found' });
      }
    }

    if (!req.headers.authorization && (!property.approvalStatus || property.approvalStatus === 'approved')) {
      res.set('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=600');
    }

    res.json({ success: true, property });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch property' });
  }
};

export const createProperty = async (req, res) => {
  try {
    const {
      title, description, address, city, state, country, zipCode,
      lat, lng, price, propertyType, amenities, bedrooms, beds, bathrooms,
      maxGuests, houseRules, cancellationPolicy, priceUnit
    } = req.body;

    // Parse amenities
    let parsedAmenities = amenities;
    if (typeof amenities === 'string') {
      try {
        parsedAmenities = JSON.parse(amenities);
      } catch {
        parsedAmenities = amenities.split(',').map(a => a.trim()).filter(Boolean);
      }
    }

    // Handle image uploads & sanitized JSON image URLs (strict cap: max 10 total)
    const incomingFiles = Array.isArray(req.files) ? req.files : [];
    let jsonImages = [];
    if (req.body.images !== undefined && req.body.images !== '') {
      const sanitized = sanitizePropertyImagesInput(req.body.images, { maxImages: MAX_PROPERTY_IMAGES });
      if (!sanitized.valid) {
        return res.status(400).json({ success: false, message: sanitized.message });
      }
      jsonImages = sanitized.images;
    }

    if (incomingFiles.length + jsonImages.length > MAX_PROPERTY_IMAGES) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_PROPERTY_IMAGES} images allowed per property.`
      });
    }

    let uploadedImages = [];
    if (incomingFiles.length > 0) {
      const uploadPromises = incomingFiles.map(async (file, idx) => {
        const result = await uploadToImageKit(
          file,
          `${req.user._id}_${Date.now()}_${idx}`,
          '/homexa/properties',
          { tags: ['homexa', 'property'] }
        );
        return {
          url: result.url,
          fileId: result.fileId,
          thumbnailUrl: result.thumbnailUrl || result.url
        };
      });
      uploadedImages = await Promise.all(uploadPromises);
    }

    let images = [...jsonImages, ...uploadedImages];
    if (images.length === 0) {
      images = [{ url: '/assets/stays/bangalore-garden-home.jpg' }];
    }

    const hasLat = lat !== undefined && lat !== null && String(lat).trim() !== '';
    const hasLng = lng !== undefined && lng !== null && String(lng).trim() !== '';
    const parsedLat = hasLat ? Number(lat) : 20.5937;
    const parsedLng = hasLng ? Number(lng) : 78.9629;
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      return res.status(400).json({ success: false, message: 'Invalid latitude or longitude coordinates' });
    }
    const approvalStatus = req.user.role === 'admin' ? 'approved' : 'pending';

    let property;
    try {
      property = await Property.create({
        title,
        description,
        location: {
          address,
          city,
          state,
          country: country || 'India',
          zipCode: zipCode || '',
          coordinates: { lat: parsedLat, lng: parsedLng },
          geo: { type: 'Point', coordinates: [parsedLng, parsedLat] }
        },
        price: Number(price),
        priceUnit: priceUnit || 'night',
        propertyType,
        amenities: parsedAmenities || [],
        bedrooms: Number(bedrooms) || 1,
        beds: Number(beds) || 1,
        bathrooms: Number(bathrooms) || 1,
        maxGuests: Number(maxGuests) || 2,
        images,
        host: req.user._id,
        houseRules: houseRules || 'No smoking, No parties, Check-in after 2PM',
        cancellationPolicy: cancellationPolicy || 'flexible',
        approvalStatus
      });
    } catch (createErr) {
      if (uploadedImages.length > 0) {
        await Promise.allSettled(uploadedImages.map((img) => deleteFromImageKit(img.fileId)));
      }
      throw createErr;
    }

    const populated = await property.populate('host', 'name avatar');
    const responsePayload = {
      success: true,
      message: approvalStatus === 'pending'
        ? 'Property submitted and awaiting admin approval'
        : 'Property created',
      property: populated
    };
    res.status(201).json(responsePayload);
  } catch (error) {
    console.error('Create property error:', error);
    const statusCode = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    const message = error.name === 'ValidationError'
      ? Object.values(error.errors).map(e => e.message).join(', ')
      : (statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Failed to create property' : (error.message || 'Failed to create property'));
    res.status(statusCode).json({ success: false, message });
  }
};

export const updateProperty = async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const updatableFields = [
      'title', 'description', 'price', 'propertyType', 'bedrooms',
      'beds', 'bathrooms', 'maxGuests', 'houseRules', 'cancellationPolicy',
      'isAvailable', 'priceUnit'
    ];
    
    updatableFields.forEach(field => {
      if (req.body[field] !== undefined) {
        property[field] = req.body[field];
      }
    });

    if (req.body.amenities) {
      try {
        property.amenities = typeof req.body.amenities === 'string' ? JSON.parse(req.body.amenities) : req.body.amenities;
      } catch {
        property.amenities = req.body.amenities;
      }
    }

    // Update location fields including country and zipCode
    if (req.body.address) property.location.address = req.body.address;
    if (req.body.city) property.location.city = req.body.city;
    if (req.body.state) property.location.state = req.body.state;
    if (req.body.country) property.location.country = req.body.country;
    if (req.body.zipCode) property.location.zipCode = req.body.zipCode;

    if (req.body.lat !== undefined && req.body.lng !== undefined && String(req.body.lat).trim() !== '' && String(req.body.lng).trim() !== '') {
      const pLat = Number(req.body.lat);
      const pLng = Number(req.body.lng);
      if (
        !Number.isFinite(pLat) ||
        !Number.isFinite(pLng) ||
        pLat < -90 ||
        pLat > 90 ||
        pLng < -180 ||
        pLng > 180
      ) {
        return res.status(400).json({ success: false, message: 'Invalid latitude or longitude coordinates' });
      }
      property.location.coordinates = { lat: pLat, lng: pLng };
      property.location.geo = { type: 'Point', coordinates: [pLng, pLat] };
    }

    // Determine retained existing images and orphaned ImageKit files to clean up after save
    const previousImages = Array.isArray(property.images) ? property.images : [];
    let retainedImages = previousImages;

    if (req.body.existingImages !== undefined) {
      let retainedRaw;
      try {
        retainedRaw = typeof req.body.existingImages === 'string'
          ? JSON.parse(req.body.existingImages)
          : req.body.existingImages;
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid existingImages JSON format.' });
      }
      if (!Array.isArray(retainedRaw)) {
        return res.status(400).json({ success: false, message: 'existingImages must be an array.' });
      }

      const retainedUrls = new Set();
      for (const entry of retainedRaw) {
        const rawUrl = typeof entry === 'string'
          ? entry
          : (entry && typeof entry === 'object' && !Array.isArray(entry) && typeof entry.url === 'string' ? entry.url : null);
        if (rawUrl === null) {
          return res.status(400).json({ success: false, message: 'Each retained image must be a valid URL string or { url } object.' });
        }
        const check = validateImageUrl(rawUrl, { allowLocalAsset: true });
        if (!check.valid) {
          return res.status(400).json({ success: false, message: check.message });
        }
        retainedUrls.add(check.value);
      }

      retainedImages = previousImages.filter((img) => {
        const currentUrl = typeof img === 'string' ? img : img?.url;
        return typeof currentUrl === 'string' && retainedUrls.has(currentUrl);
      });
    }

    const incomingFiles = Array.isArray(req.files) ? req.files : [];
    if (retainedImages.length + incomingFiles.length > MAX_PROPERTY_IMAGES) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_PROPERTY_IMAGES} images allowed per property.`
      });
    }

    // Track orphaned ImageKit fileIds for deletion ONLY after database save succeeds
    const retainedIdSet = new Set(
      retainedImages.map((img) => img?.fileId || img?.url).filter(Boolean)
    );
    const orphanedFileIds = previousImages
      .filter((img) => img?.fileId && !retainedIdSet.has(img.fileId) && !retainedIdSet.has(img.url))
      .map((img) => img.fileId);

    // Add newly uploaded images
    let newImages = [];
    if (incomingFiles.length > 0) {
      const uploadPromises = incomingFiles.map(async (file, idx) => {
        const result = await uploadToImageKit(
          file,
          `${req.user._id}_${Date.now()}_${idx}`,
          '/homexa/properties',
          { tags: ['homexa', 'property'] }
        );
        return { url: result.url, fileId: result.fileId, thumbnailUrl: result.thumbnailUrl || result.url };
      });
      newImages = await Promise.all(uploadPromises);
    }

    property.images = [...retainedImages, ...newImages];

    if (req.user.role !== 'admin' && property.approvalStatus === 'rejected') {
      property.approvalStatus = 'pending';
      property.rejectionReason = '';
    }

    try {
      await property.save();
    } catch (saveErr) {
      if (newImages.length > 0) {
        await Promise.allSettled(newImages.map((img) => deleteFromImageKit(img.fileId)));
      }
      throw saveErr;
    }

    if (orphanedFileIds.length > 0) {
      await Promise.allSettled(orphanedFileIds.map((fileId) => deleteFromImageKit(fileId)));
    }

    const updated = await property.populate('host', 'name avatar');

    res.json({ success: true, message: 'Property updated', property: updated });
  } catch (error) {
    console.error('Update error:', error);
    const statusCode = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    const message = error.name === 'ValidationError'
      ? Object.values(error.errors).map(e => e.message).join(', ')
      : (statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Failed to update property' : (error.message || 'Failed to update property'));
    res.status(statusCode).json({ success: false, message });
  }
};

export const deleteProperty = async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Check for active or upcoming bookings
    const activeBookings = await Booking.find({
      property: property._id,
      status: { $in: ['confirmed', 'pending'] },
      checkOut: { $gt: new Date() }
    });

    if (activeBookings.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete property with active or upcoming bookings'
      });
    }

    const imageFileIds = (Array.isArray(property.images) ? property.images : [])
      .map((img) => img?.fileId)
      .filter(Boolean);

    await property.deleteOne();
    if (imageFileIds.length > 0) {
      await Promise.allSettled(imageFileIds.map((fileId) => deleteFromImageKit(fileId)));
    }
    res.json({ success: true, message: 'Property deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete property' });
  }
};

export const getHostProperties = async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { host: req.user._id };
    const properties = await Property.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, properties });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch host properties' });
  }
};

export const createPropertyReview = async (req, res) => {
  try {
    const { rating, comment } = req.body || {};
    const propertyId = req.params.id;
    const numericRating = Number(rating);

    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'Please provide a rating between 1 and 5' });
    }

    if (typeof comment !== 'string' || !comment.trim()) {
      return res.status(400).json({ success: false, message: 'Please provide a review comment' });
    }

    const cleanComment = comment.trim();
    if (cleanComment.length > 2000) {
      return res.status(400).json({ success: false, message: 'Review comment cannot exceed 2000 characters' });
    }

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.approvalStatus && property.approvalStatus !== 'approved') {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    // All logged-in users can leave reviews

    // Check if user already reviewed
    const existingIndex = property.reviews.findIndex(
      r => r.user && r.user.toString() === req.user._id.toString()
    );

    if (existingIndex !== -1) {
      property.reviews[existingIndex].rating = numericRating;
      property.reviews[existingIndex].comment = cleanComment;
      property.reviews[existingIndex].createdAt = new Date();
    } else {
      property.reviews.push({
        user: req.user._id,
        rating: numericRating,
        comment: cleanComment,
        createdAt: new Date()
      });
    }

    // Recalculate average rating & count
    const totalReviews = property.reviews.length;
    const avgRating = totalReviews > 0
      ? Number((property.reviews.reduce((acc, item) => (item.rating || 0) + acc, 0) / totalReviews).toFixed(1))
      : 5;

    property.rating = {
      average: avgRating,
      count: totalReviews
    };

    await property.save();

    const updated = await Property.findById(propertyId)
      .populate('host', 'name avatar bio isHost hostVerified')
      .populate('reviews.user', 'name avatar');

    res.status(201).json({
      success: true,
      message: existingIndex !== -1 ? 'Review updated successfully' : 'Review posted successfully',
      property: updated
    });
  } catch (error) {
    console.error('Review error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit review' });
  }
};

export const deletePropertyReview = async (req, res) => {
  try {
    const { id: propertyId, reviewId } = req.params;

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.approvalStatus && property.approvalStatus !== 'approved' && req.user.role !== 'admin') {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    const reviewIndex = property.reviews.findIndex(r => 
      r._id?.toString() === reviewId
    );

    if (reviewIndex === -1) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    const review = property.reviews[reviewIndex];
    const isOwner = Boolean(review.user && review.user.toString() === req.user._id.toString());
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this review' });
    }

    property.reviews.splice(reviewIndex, 1);

    // Recalculate average rating & count
    const totalReviews = property.reviews.length;
    const avgRating = totalReviews > 0
      ? Number((property.reviews.reduce((acc, item) => (item.rating || 0) + acc, 0) / totalReviews).toFixed(1))
      : 4.8;

    property.rating = {
      average: avgRating,
      count: totalReviews
    };

    await property.save();

    const updated = await Property.findById(propertyId)
      .populate('host', 'name avatar bio isHost hostVerified')
      .populate('reviews.user', 'name avatar');

    res.json({
      success: true,
      message: 'Review deleted successfully',
      property: updated
    });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete review' });
  }
};

export const toggleReviewHelpful = async (req, res) => {
  try {
    const { id: propertyId, reviewId } = req.params;

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    if (property.approvalStatus && property.approvalStatus !== 'approved') {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    const review = property.reviews.id(reviewId) || property.reviews.find(r => r._id?.toString() === reviewId);
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (!review.likes) {
      review.likes = [];
    }

    const userIdStr = req.user._id.toString();
    const existingIndex = review.likes.findIndex(uid => uid.toString() === userIdStr);

    if (existingIndex > -1) {
      review.likes.splice(existingIndex, 1);
    } else {
      review.likes.push(req.user._id);
    }

    await property.save();

    const updated = await Property.findById(propertyId)
      .populate('host', 'name avatar bio isHost hostVerified')
      .populate('reviews.user', 'name avatar');

    res.json({
      success: true,
      message: existingIndex > -1 ? 'Helpful mark removed' : 'Marked as helpful',
      likesCount: review.likes.length,
      hasLiked: existingIndex === -1,
      property: updated
    });
  } catch (error) {
    console.error('Toggle helpful error:', error);
    res.status(500).json({ success: false, message: 'Failed to update helpful feedback' });
  }
};
