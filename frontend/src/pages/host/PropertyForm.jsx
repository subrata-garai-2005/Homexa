import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPropertyById, fetchHostProperties, invalidatePropertiesCache } from '../../store/slices/propertySlice';
import { setUser } from '../../store/slices/authSlice';
import api, { sanitizeCachedUser } from '../../api/axios';
import { toast } from '../../utils/toast';
import {
  ALLOWED_IMAGE_ACCEPT,
  MAX_PROPERTY_IMAGES,
  LOCAL_MEDIA,
  extractImageUrl,
  handleImageFallback,
  validateImageFile
} from '../../utils/media';
import { FiUpload, FiX, FiZap, FiMapPin, FiDollarSign } from 'react-icons/fi';

const amenitiesOptions = [
  'wifi', 'kitchen', 'washer', 'dryer', 'ac', 'heating', 'tv', 'pool',
  'gym', 'parking', 'elevator', 'workspace', 'pets', 'breakfast',
  'beach_access', 'fireplace', 'bbq'
];

const PropertyForm = () => {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { selectedProperty } = useSelector(s => s.properties);
  const dispatch = useDispatch();

  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    zipCode: '',
    lat: '20.5937',
    lng: '78.9629',
    price: '',
    priceUnit: 'night',
    propertyType: 'apartment',
    amenities: [],
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    maxGuests: 2,
    houseRules: '',
    cancellationPolicy: 'flexible'
  });

  // Separate existing images (from server) and new files (File objects)
  const [existingImages, setExistingImages] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [newFilePreviews, setNewFilePreviews] = useState([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const previewUrlsRef = useRef([]);

  const [loadedPropId, setLoadedPropId] = useState(null);

  useEffect(() => {
    previewUrlsRef.current = newFilePreviews;
  }, [newFilePreviews]);

  // Revoke any remaining object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => {
        if (typeof url === 'string' && url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
    };
  }, []);

  useEffect(() => {
    if (isEdit && id) {
      dispatch(fetchPropertyById(id));
    }
  }, [id, isEdit, dispatch]);

  if (isEdit && selectedProperty && selectedProperty._id === id && loadedPropId !== selectedProperty._id) {
    setLoadedPropId(selectedProperty._id);
    setForm({
      title: selectedProperty.title || '',
      description: selectedProperty.description || '',
      address: selectedProperty.location?.address || '',
      city: selectedProperty.location?.city || '',
      state: selectedProperty.location?.state || '',
      country: selectedProperty.location?.country || 'India',
      zipCode: selectedProperty.location?.zipCode || '',
      lat: selectedProperty.location?.coordinates?.lat?.toString() || '20.5937',
      lng: selectedProperty.location?.coordinates?.lng?.toString() || '78.9629',
      price: selectedProperty.price?.toString() || '',
      priceUnit: selectedProperty.priceUnit || 'night',
      propertyType: selectedProperty.propertyType || 'apartment',
      amenities: (selectedProperty.amenities || []).map(a =>
        typeof a === 'string' ? a : (a?.icon || a?.name || '').toLowerCase()
      ).filter(Boolean),
      bedrooms: selectedProperty.bedrooms || 1,
      beds: selectedProperty.beds || 1,
      bathrooms: selectedProperty.bathrooms || 1,
      maxGuests: selectedProperty.maxGuests || 2,
      houseRules: selectedProperty.houseRules || '',
      cancellationPolicy: selectedProperty.cancellationPolicy || 'flexible'
    });

    if (selectedProperty.images && Array.isArray(selectedProperty.images)) {
      const safeUrls = selectedProperty.images
        .map((img) => extractImageUrl(img, ''))
        .filter(Boolean);
      setExistingImages(safeUrls);
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));
  };

  const handleAmenityToggle = (amenity) => {
    setForm(f => ({
      ...f,
      amenities: f.amenities.includes(amenity)
        ? f.amenities.filter(a => a !== amenity)
        : [...f.amenities, amenity]
    }));
  };

  const processSelectedFiles = (fileList) => {
    const selected = Array.from(fileList || []);
    if (selected.length === 0) return;

    const validFiles = [];
    const errors = [];

    for (const file of selected) {
      const check = validateImageFile(file);
      if (check.valid) {
        validFiles.push(file);
      } else {
        errors.push(`${file.name || 'File'}: ${check.reason}`);
      }
    }

    if (errors.length > 0) {
      toast.warning(errors[0]);
    }
    if (validFiles.length === 0) return;

    const remainingSlots = MAX_PROPERTY_IMAGES - (existingImages.length + newFiles.length);
    if (remainingSlots <= 0) {
      toast.warning(`Maximum ${MAX_PROPERTY_IMAGES} images allowed in total`);
      return;
    }

    if (validFiles.length > remainingSlots) {
      toast.warning(`Maximum ${MAX_PROPERTY_IMAGES} images allowed. Adding the first ${remainingSlots}.`);
    }

    const acceptedFiles = validFiles.slice(0, remainingSlots);
    const createdPreviews = acceptedFiles.map((file) => URL.createObjectURL(file));
    setNewFiles((prev) => [...prev, ...acceptedFiles]);
    setNewFilePreviews((prev) => [...prev, ...createdPreviews]);
  };

  const handleImageChange = (e) => {
    processSelectedFiles(e.target.files);
    // Clear input value so the same file can be re-selected after removal
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    processSelectedFiles(e.dataTransfer?.files);
  };

  const removeExistingImage = (idx) => {
    setExistingImages(prev => prev.filter((_, i) => i !== idx));
  };

  const removeNewFile = (idx) => {
    const targetUrl = newFilePreviews[idx];
    if (typeof targetUrl === 'string' && targetUrl.startsWith('blob:')) {
      URL.revokeObjectURL(targetUrl);
    }
    setNewFiles(prev => prev.filter((_, i) => i !== idx));
    setNewFilePreviews(prev => prev.filter((_, i) => i !== idx));
  };

  const generateAIDescription = async () => {
    if (!form.title || !form.city) {
      toast.warning('Please enter title and city first');
      return;
    }
    setAiLoading(true);
    try {
      const res = await api.post('/ai/generate-description', {
        title: form.title,
        propertyType: form.propertyType,
        city: form.city,
        bedrooms: form.bedrooms,
        amenities: form.amenities,
        price: form.price
      });
      if (res.data?.description) {
        setForm(f => ({ ...f, description: res.data.description }));
        toast.success('Description generated');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'AI generation failed. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.title.trim()) {
      toast.warning('Please provide a property title');
      return;
    }
    if (!form.price || Number(form.price) <= 0) {
      toast.warning('Please enter a valid price');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (key === 'amenities') {
          formData.append(key, JSON.stringify(value));
        } else {
          formData.append(key, value);
        }
      });

      // BUG FIX: Correctly send existing retained images to backend in edit mode
      if (isEdit) {
        formData.append('existingImages', JSON.stringify(existingImages));
      }

      // Append all newly selected image files
      newFiles.forEach(file => {
        formData.append('images', file);
      });

      if (isEdit) {
        await api.put(`/properties/${id}`, formData);
        toast.success('Property updated');
      } else {
        const res = await api.post('/properties', formData);
        if (res.data?.user) {
          dispatch(setUser(res.data.user));
          if (typeof localStorage !== 'undefined' && localStorage.getItem('homely_has_session') === '1') {
            const safeUser = sanitizeCachedUser(res.data.user);
            if (safeUser) localStorage.setItem('homely_user', JSON.stringify(safeUser));
          }
        }
        toast.success('Property listed');
      }

      invalidatePropertiesCache();
      dispatch(fetchHostProperties());
      navigate('/host');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save property');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen transition-colors py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            {isEdit ? 'Edit property' : 'Add new property'}
          </h1>
          <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm">
            {isEdit ? 'Update listing details and photos' : 'Publish a verified stay directly to Homexa'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Info */}
          <div className="card p-6">
            <h3 className="font-medium text-base mb-4 flex items-center gap-2 text-[#1f1b16] dark:text-[#efe9de]">
              <FiMapPin className="w-4 h-4 text-primary-500" /> Basic details
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Property title *
                </label>
                <input
                  name="title"
                  required
                  value={form.title}
                  onChange={handleChange}
                  placeholder="e.g., Luxury Beachfront Villa with Private Pool"
                  className="input-field"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Property type *
                </label>
                <select
                  name="propertyType"
                  value={form.propertyType}
                  onChange={handleChange}
                  className="input-field"
                >
                  <option value="apartment">Apartment</option>
                  <option value="house">House</option>
                  <option value="villa">Villa</option>
                  <option value="cabin">Cabin</option>
                  <option value="beachfront">Beachfront</option>
                  <option value="luxury">Luxury</option>
                  <option value="unique">Unique</option>
                  <option value="budget">Budget</option>
                  <option value="countryside">Countryside</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 flex items-center gap-1">
                  <FiDollarSign className="w-3.5 h-3.5" /> Price per {form.priceUnit} (₹) *
                </label>
                <input
                  name="price"
                  type="number"
                  required
                  min="1"
                  value={form.price}
                  onChange={handleChange}
                  placeholder="5000"
                  className="input-field"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] block">
                    Description *
                  </label>
                  <button
                    type="button"
                    onClick={generateAIDescription}
                    disabled={aiLoading}
                    className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f1b16] hover:bg-[#35312b] dark:bg-[#efe9de] dark:text-[#1f1b16] dark:hover:bg-white text-[#efe9de] disabled:opacity-50 cursor-pointer transition-colors font-medium"
                  >
                    <FiZap className="w-3 h-3 text-amber-400 dark:text-amber-600" /> {aiLoading ? 'Generating…' : 'Draft description'}
                  </button>
                </div>
                <textarea
                  name="description"
                  required
                  value={form.description}
                  onChange={handleChange}
                  rows={5}
                  placeholder="Describe your property, vibes, nearby attractions..."
                  className="input-field resize-none"
                />
              </div>
            </div>
          </div>

          {/* Location */}
          <div className="card p-6">
            <h3 className="font-medium text-base mb-4 text-[#1f1b16] dark:text-[#efe9de]">Location</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Address *
                </label>
                <input
                  name="address"
                  required
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Street address or locality"
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  City *
                </label>
                <input
                  name="city"
                  required
                  value={form.city}
                  onChange={handleChange}
                  placeholder="e.g. Goa"
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  State *
                </label>
                <input
                  name="state"
                  required
                  value={form.state}
                  onChange={handleChange}
                  placeholder="e.g. Goa"
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Country
                </label>
                <input
                  name="country"
                  value={form.country}
                  onChange={handleChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Zip code
                </label>
                <input
                  name="zipCode"
                  value={form.zipCode}
                  onChange={handleChange}
                  placeholder="403001"
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Latitude *
                </label>
                <input
                  name="lat"
                  required
                  type="number"
                  step="any"
                  value={form.lat}
                  onChange={handleChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                  Longitude *
                </label>
                <input
                  name="lng"
                  required
                  type="number"
                  step="any"
                  value={form.lng}
                  onChange={handleChange}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="card p-6">
            <h3 className="font-medium text-base mb-4 text-[#1f1b16] dark:text-[#efe9de]">Capacity &amp; layout</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { name: 'bedrooms', label: 'Bedrooms' },
                { name: 'beds', label: 'Beds' },
                { name: 'bathrooms', label: 'Bathrooms' },
                { name: 'maxGuests', label: 'Max guests' }
              ].map(field => (
                <div key={field.name}>
                  <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">
                    {field.label}
                  </label>
                  <input
                    name={field.name}
                    type="number"
                    min="1"
                    value={form[field.name]}
                    onChange={handleChange}
                    className="input-field"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Amenities */}
          <div className="card p-6">
            <h3 className="font-medium text-base mb-4 text-[#1f1b16] dark:text-[#efe9de]">Amenities</h3>
            <div className="flex flex-wrap gap-2">
              {amenitiesOptions.map(amenity => (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => handleAmenityToggle(amenity)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border capitalize transition-colors cursor-pointer ${
                    form.amenities.includes(amenity)
                      ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#1f1b16] border-[#1f1b16] dark:border-[#efe9de]'
                      : 'bg-[#fdfbf7] dark:bg-[#262421] border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-[#5e554a] dark:text-[#aaa398] hover:border-[#1f1b16]/25'
                  }`}
                >
                  {amenity.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {/* Images */}
          <div className="card p-6">
            <h3 className="font-medium text-base mb-4 text-[#1f1b16] dark:text-[#efe9de]">Photos</h3>
            <div
              onDragEnter={handleDragOver}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                isDragActive
                  ? 'border-primary-500 bg-primary-500/5'
                  : 'border-[#1f1b16]/15 dark:border-[#efe9de]/15 hover:border-[#1f1b16]/30 dark:hover:border-[#efe9de]/30'
              }`}
            >
              <FiUpload className="w-7 h-7 mx-auto text-[#7b7266] mb-3" />
              <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mb-1">
                Drag and drop or choose property images (max {MAX_PROPERTY_IMAGES}, up to 5MB each)
              </p>
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mb-3">
                Allowed formats: JPEG, PNG, WebP, GIF (SVG files are blocked for security)
              </p>
              <input
                type="file"
                multiple
                accept={ALLOWED_IMAGE_ACCEPT}
                onChange={handleImageChange}
                className="hidden"
                id="image-upload"
              />
              <label
                htmlFor="image-upload"
                className="btn-secondary !py-2 text-sm cursor-pointer inline-block"
              >
                Choose files
              </label>
            </div>

            {/* Display Existing Images */}
            {existingImages.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-2">
                  Existing listing images ({existingImages.length}/{MAX_PROPERTY_IMAGES})
                </p>
                <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                  {existingImages.map((url, i) => (
                    <div key={`exist-${url}-${i}`} className="relative aspect-square rounded-lg overflow-hidden group border border-[#1f1b16]/10 dark:border-[#efe9de]/10 bg-[#efe9df] dark:bg-[#262421]">
                      <img
                        src={extractImageUrl(url, LOCAL_MEDIA.defaultStay)}
                        onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                        alt={`${form.title || 'Property listing'} — existing photo ${i + 1}`}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <button
                        type="button"
                        onClick={() => removeExistingImage(i)}
                        title="Remove image"
                        aria-label={`Remove existing photo ${i + 1}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 bg-[#161513]/80 hover:bg-red-600 text-white rounded-md flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Display New Uploads */}
            {newFilePreviews.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-2">
                  New photos to upload ({newFilePreviews.length})
                </p>
                <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                  {newFilePreviews.map((url, i) => (
                    <div key={`new-${url}-${i}`} className="relative aspect-square rounded-lg overflow-hidden group border-2 border-primary-500 bg-[#efe9df] dark:bg-[#262421]">
                      <img
                        src={url}
                        alt={`${form.title || 'Property listing'} — new photo ${i + 1}`}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <button
                        type="button"
                        onClick={() => removeNewFile(i)}
                        title="Remove image"
                        aria-label={`Remove new photo ${i + 1}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 bg-[#161513]/80 hover:bg-red-600 text-white rounded-md flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => navigate('/host')}
              className="btn-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary !px-8 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Saving...' : isEdit ? 'Update Property' : 'Create Property'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PropertyForm;
