import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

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

export const fetchProperties = createAsyncThunk('properties/fetchAll', async (params = {}, { rejectWithValue }) => {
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
        const normalized = { ...res.data, isPreview: false, hasSamplePreviews: false };
        if (res.data.properties.length > 0) {
          propertiesQueryCache.set(cacheKey, { ts: Date.now(), data: normalized });
          writeCachedPropertiesToStorage(res.data.properties);
        }
        return normalized;
      }
      return {
        success: true,
        isPreview: false,
        hasSamplePreviews: false,
        properties: [],
        pagination: {
          total: 0,
          page: Math.max(1, Number(params.page) || 1),
          pages: 1,
          limit: Math.max(1, Number(params.limit) || 12)
        }
      };
    } catch (err) {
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
          hasSamplePreviews: false,
          properties: stored.slice(0, limit),
          pagination: { total: stored.length, page: 1, pages: Math.ceil(stored.length / limit) || 1, limit }
        };
      }
      return rejectWithValue(err.response?.data?.message || 'Unable to load properties right now');
    } finally {
      inFlightPropertiesRequests.delete(cacheKey);
    }
  })();

  inFlightPropertiesRequests.set(cacheKey, requestPromise);
  return requestPromise;
});

export const fetchPropertyById = createAsyncThunk('properties/fetchById', async (id, { getState, rejectWithValue }) => {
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
    const status = err?.response?.status;
    if (status === 404 || status === 403 || status === 410) {
      return rejectWithValue(err.response?.data?.message || 'Property not found');
    }
    const stateMatch = getState?.()?.properties?.properties?.find((p) => p._id === id);
    if (stateMatch) return stateMatch;
    const storedMatch = readCachedPropertiesFromStorage().find((p) => p._id === id);
    if (storedMatch) return storedMatch;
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
        state.isPreview = false;
        state.hasSamplePreviews = false;
      })
      .addCase(fetchProperties.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.isPreview = false;
        state.hasSamplePreviews = false;
      })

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
        if (action.payload?._id) state.hostProperties.unshift(action.payload);
      })
      .addCase(updateProperty.fulfilled, (state, action) => {
        invalidatePropertiesCache();
        if (!action.payload?._id) return;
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
