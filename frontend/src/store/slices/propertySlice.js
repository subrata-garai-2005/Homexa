import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../api/axios.js';
import { RANDOM_STAYS } from '../../data/mockStays.js';

const isMockId = (id) => {
  const str = String(id || '');
  return str.startsWith('stay-') || str.startsWith('mock');
};

const normalizeTypeForFallback = (type) => {
  const t = String(type || '').toLowerCase();
  const aliases = {
    flat: 'apartment',
    'guest-house': 'unique',
    hotel: 'luxury',
  };
  return aliases[t] || t;
};

const extractAmenityTokens = (amenities = []) =>
  amenities.map(a => (typeof a === 'string' ? a : `${a?.icon || ''} ${a?.name || ''}`).toLowerCase());

const filterMockStays = (params = {}) => {
  let filtered = [...RANDOM_STAYS];
  if (params.city) {
    const qCity = params.city.toLowerCase().trim();
    filtered = filtered.filter(p =>
      p.location?.city?.toLowerCase().includes(qCity) ||
      p.location?.state?.toLowerCase().includes(qCity) ||
      p.title?.toLowerCase().includes(qCity)
    );
  }
  if (params.propertyType && params.propertyType !== 'all') {
    const targetType = params.propertyType.toLowerCase();
    filtered = filtered.filter(p => {
      const rawType = p.propertyType?.toLowerCase();
      return rawType === targetType || normalizeTypeForFallback(rawType) === targetType;
    });
  }
  if (params.search) {
    const q = params.search.toLowerCase().trim();
    filtered = filtered.filter(p =>
      p.title?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q) ||
      p.location?.city?.toLowerCase().includes(q) ||
      p.location?.state?.toLowerCase().includes(q)
    );
  }
  if (params.minPrice) {
    const min = Number(params.minPrice);
    if (!isNaN(min)) filtered = filtered.filter(p => Number(p.price) >= min);
  }
  if (params.maxPrice) {
    const max = Number(params.maxPrice);
    if (!isNaN(max)) filtered = filtered.filter(p => Number(p.price) <= max);
  }
  if (params.bedrooms) {
    const beds = Number(params.bedrooms);
    if (!isNaN(beds)) filtered = filtered.filter(p => Number(p.bedrooms) >= beds);
  }
  if (params.amenities && params.amenities.length > 0) {
    const required = Array.isArray(params.amenities)
      ? params.amenities
      : String(params.amenities).split(',').map(s => s.trim()).filter(Boolean);
    if (required.length > 0) {
      filtered = filtered.filter(p => {
        const tokens = extractAmenityTokens(p.amenities).join(' ');
        return required.every(req => tokens.includes(req.toLowerCase()));
      });
    }
  }
  if (params.sort === 'price_low') {
    filtered.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (params.sort === 'price_high') {
    filtered.sort((a, b) => (b.price || 0) - (a.price || 0));
  } else if (params.sort === 'rating') {
    filtered.sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0));
  }

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.max(1, Number(params.limit) || 12);
  const startIndex = (page - 1) * limit;
  const paginated = filtered.slice(startIndex, startIndex + limit);

  return {
    success: true,
    isPreview: true,
    properties: paginated.map(p => ({ ...p, isPreview: true })),
    pagination: {
      total: filtered.length,
      page,
      pages: Math.ceil(filtered.length / limit) || 1,
      limit
    }
  };
};

const propertiesQueryCache = new Map();
const inFlightPropertiesRequests = new Map();
const propertyDetailCache = new Map();
const inFlightPropertyDetailRequests = new Map();
const PROPERTIES_CACHE_TTL_MS = 30000;
const LS_PROPERTIES_KEY = 'homexa_cached_properties_v1';

const readCachedPropertiesFromStorage = () => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LS_PROPERTIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeCachedPropertiesToStorage = (list = []) => {
  try {
    if (typeof localStorage === 'undefined' || !Array.isArray(list) || list.length === 0) return;
    const existing = readCachedPropertiesFromStorage();
    const byId = new Map();
    for (const item of [...list, ...existing]) {
      if (item && item._id && !byId.has(item._id)) {
        byId.set(item._id, item);
      }
      if (byId.size >= 40) break;
    }
    localStorage.setItem(LS_PROPERTIES_KEY, JSON.stringify([...byId.values()]));
  } catch {
    // Ignore storage quota / private mode errors
  }
};

export const invalidatePropertiesCache = () => {
  propertiesQueryCache.clear();
  inFlightPropertiesRequests.clear();
  propertyDetailCache.clear();
  inFlightPropertyDetailRequests.clear();
};

export const fetchProperties = createAsyncThunk('properties/fetchAll', async (params = {}) => {
  const cacheKey = JSON.stringify(params || {});
  const cachedEntry = propertiesQueryCache.get(cacheKey);
  if (cachedEntry && Date.now() - cachedEntry.ts < PROPERTIES_CACHE_TTL_MS) {
    return cachedEntry.data;
  }

  if (inFlightPropertiesRequests.has(cacheKey)) {
    return inFlightPropertiesRequests.get(cacheKey);
  }

  const requestPromise = (async () => {
    try {
      const res = await api.get('/properties', { params });
      if (res.data && Array.isArray(res.data.properties)) {
        const page = Math.max(1, Number(params.page) || 1);
        const limit = Math.max(1, Number(params.limit) || 12);
        const hasSearchOrStrictFilter = Boolean(
          params.search ||
          params.minPrice ||
          params.maxPrice ||
          params.bedrooms ||
          (params.amenities && params.amenities.length > 0)
        );
        const hasBrowseFilter = Boolean(
          params.city || (params.propertyType && params.propertyType !== 'all')
        );
        const hasNoFilters = !hasSearchOrStrictFilter && !hasBrowseFilter;
        const liveProps = res.data.properties;
        const liveTotal = res.data.pagination?.total ?? liveProps.length;

        if (liveProps.length === 0 && hasNoFilters && page === 1) {
          return filterMockStays(params);
        }

        // If a category/destination pill has zero live listings yet, show matching curated preview stays
        if (liveProps.length === 0 && !hasSearchOrStrictFilter && hasBrowseFilter && page === 1) {
          const previewMatches = filterMockStays(params);
          if (previewMatches.properties.length > 0) {
            return { ...previewMatches, hasSamplePreviews: true };
          }
        }

        // Keep live listings first and pad sparse unfiltered catalogs with clearly labeled sample previews
        if (hasNoFilters && page === 1 && liveProps.length > 0 && liveTotal <= liveProps.length && liveProps.length < Math.min(limit, 8)) {
          const liveTitles = new Set(liveProps.map((p) => String(p.title || '').trim().toLowerCase()));
          const fillerLimit = Math.min(limit, 12) - liveProps.length;
          const fillers = RANDOM_STAYS
            .filter((s) => !liveTitles.has(String(s.title || '').trim().toLowerCase()))
            .slice(0, Math.max(0, fillerLimit))
            .map((s) => ({ ...s, isPreview: true }));
          if (fillers.length > 0) {
            const merged = [...liveProps, ...fillers];
            const enriched = {
              ...res.data,
              isPreview: false,
              hasSamplePreviews: true,
              properties: merged,
              pagination: {
                ...(res.data.pagination || {}),
                total: merged.length,
                page: 1,
                pages: 1,
                limit
              }
            };
            propertiesQueryCache.set(cacheKey, { ts: Date.now(), data: enriched });
            writeCachedPropertiesToStorage(liveProps);
            return enriched;
          }
        }

        const normalized = { ...res.data, isPreview: false, hasSamplePreviews: false };
        if (liveProps.length > 0) {
          propertiesQueryCache.set(cacheKey, { ts: Date.now(), data: normalized });
          writeCachedPropertiesToStorage(liveProps);
        }
        return normalized;
      }
      return {
        success: true,
        isPreview: false,
        properties: [],
        pagination: { total: 0, page: Math.max(1, Number(params.page) || 1), pages: 1, limit: Math.max(1, Number(params.limit) || 12) }
      };
    } catch (err) {
      console.warn('Backend unavailable, using fallback stays:', err.message);
      const stored = readCachedPropertiesFromStorage();
      const hasNoFilters =
        !params.city &&
        (!params.propertyType || params.propertyType === 'all') &&
        !params.search &&
        !params.minPrice &&
        !params.maxPrice &&
        !params.bedrooms &&
        (!params.amenities || params.amenities.length === 0);
      if (hasNoFilters && stored.length > 0) {
        const limit = Math.max(1, Number(params.limit) || 12);
        return {
          success: true,
          isPreview: false,
          properties: stored.slice(0, limit),
          pagination: { total: stored.length, page: 1, pages: Math.ceil(stored.length / limit) || 1, limit }
        };
      }
      return filterMockStays(params);
    } finally {
      inFlightPropertiesRequests.delete(cacheKey);
    }
  })();

  inFlightPropertiesRequests.set(cacheKey, requestPromise);
  return requestPromise;
});

export const fetchPropertyById = createAsyncThunk('properties/fetchById', async (id, { getState, rejectWithValue }) => {
  if (isMockId(id)) {
    const fallback = RANDOM_STAYS.find(p => p._id === id);
    if (fallback) return fallback;
    return rejectWithValue('Property not found');
  }

  const cachedDetail = propertyDetailCache.get(id);
  if (cachedDetail && Date.now() - cachedDetail.ts < PROPERTIES_CACHE_TTL_MS) {
    return cachedDetail.data;
  }

  let requestPromise = inFlightPropertyDetailRequests.get(id);
  if (!requestPromise) {
    requestPromise = api
      .get(`/properties/${id}`)
      .then((res) => {
        if (res.data?.property) {
          propertyDetailCache.set(id, { ts: Date.now(), data: res.data.property });
          writeCachedPropertiesToStorage([res.data.property]);
        }
        return res.data.property;
      })
      .finally(() => {
        inFlightPropertyDetailRequests.delete(id);
      });
    inFlightPropertyDetailRequests.set(id, requestPromise);
  }

  try {
    return await requestPromise;
  } catch (err) {
    const stateMatch = getState?.()?.properties?.properties?.find((p) => p._id === id);
    if (stateMatch) return stateMatch;
    const storedMatch = readCachedPropertiesFromStorage().find((p) => p._id === id);
    if (storedMatch) return storedMatch;
    const fallback = RANDOM_STAYS.find(p => p._id === id);
    if (fallback) return fallback;
    return rejectWithValue(err.response?.data?.message || 'Property not found');
  }
});

export const fetchHostProperties = createAsyncThunk('properties/fetchHost', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/properties/host/my-properties');
    return res.data.properties;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to fetch');
  }
});

export const createProperty = createAsyncThunk('properties/create', async (formData, { rejectWithValue }) => {
  try {
    const res = await api.post('/properties', formData);
    return res.data.property;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to create');
  }
});

export const updateProperty = createAsyncThunk('properties/update', async ({ id, formData }, { rejectWithValue }) => {
  try {
    const res = await api.put(`/properties/${id}`, formData);
    return res.data.property;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to update');
  }
});

export const deleteProperty = createAsyncThunk('properties/delete', async (id, { rejectWithValue }) => {
  try {
    await api.delete(`/properties/${id}`);
    return id;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to delete');
  }
});

const propertySlice = createSlice({
  name: 'properties',
  initialState: {
    properties: [],
    hostProperties: [],
    selectedProperty: null,
    pagination: null,
    isPreview: false,
    hasSamplePreviews: false,
    loading: false,
    detailLoading: false,
    error: null,
    filters: {
      search: '',
      city: '',
      propertyType: 'all',
      minPrice: '',
      maxPrice: '',
      bedrooms: '',
      amenities: [],
      sort: 'newest'
    }
  },
  reducers: {
    setFilters: (state, action) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = {
        search: '',
        city: '',
        propertyType: 'all',
        minPrice: '',
        maxPrice: '',
        bedrooms: '',
        amenities: [],
        sort: 'newest'
      };
    },
    clearSelectedProperty: (state) => {
      state.selectedProperty = null;
    },
    setSelectedProperty: (state, action) => {
      state.selectedProperty = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProperties.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchProperties.fulfilled, (state, action) => {
        state.loading = false;
        state.properties = action.payload?.properties || [];
        state.pagination = action.payload?.pagination || null;
        state.isPreview = Boolean(action.payload?.isPreview);
        state.hasSamplePreviews = Boolean(action.payload?.hasSamplePreviews);
      })
      .addCase(fetchProperties.rejected, (state, action) => { state.loading = false; state.error = action.payload; })

      .addCase(fetchPropertyById.pending, (state) => { 
        state.detailLoading = true; 
        state.error = null;
        state.selectedProperty = null;
      })
      .addCase(fetchPropertyById.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.selectedProperty = action.payload;
      })
      .addCase(fetchPropertyById.rejected, (state, action) => { 
        state.detailLoading = false; 
        state.selectedProperty = null;
        state.error = action.payload; 
      })

      .addCase(fetchHostProperties.fulfilled, (state, action) => {
        state.hostProperties = action.payload;
      })

      .addCase(createProperty.fulfilled, (state, action) => {
        invalidatePropertiesCache();
        state.hostProperties.unshift(action.payload);
      })
      .addCase(updateProperty.fulfilled, (state, action) => {
        invalidatePropertiesCache();
        const idx = state.hostProperties.findIndex(p => p._id === action.payload._id);
        if (idx !== -1) state.hostProperties[idx] = action.payload;
        if (state.selectedProperty?._id === action.payload._id) state.selectedProperty = action.payload;
      })
      .addCase(deleteProperty.fulfilled, (state, action) => {
        invalidatePropertiesCache();
        state.hostProperties = state.hostProperties.filter(p => p._id !== action.payload);
      });
  }
});

export const { setFilters, clearFilters, clearSelectedProperty, setSelectedProperty } = propertySlice.actions;
export default propertySlice.reducer;
