import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { setAccessToken, clearAuthTokens, sanitizeCachedUser, postRefreshWithRetry } from '../../api/axios.js';

const persistSessionHint = (user) => {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem('homely_token'); // Never persist tokens in localStorage
  const safeUser = sanitizeCachedUser(user);
  if (safeUser) {
    localStorage.setItem('homely_user', JSON.stringify(safeUser));
    localStorage.setItem('homely_has_session', '1');
  }
};

export const loginUser = createAsyncThunk('auth/login', async ({ email, password }, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/login', { email, password });
    const token = res.data.accessToken || res.data.token;
    setAccessToken(token);
    persistSessionHint(res.data.user);
    return res.data;
  } catch (err) {
    const message = err.response?.data?.message || err.message || 'Login failed';
    return rejectWithValue(message);
  }
});

export const registerUser = createAsyncThunk('auth/register', async (data, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/register', data);
    const token = res.data.accessToken || res.data.token;
    setAccessToken(token);
    persistSessionHint(res.data.user);
    return res.data;
  } catch (err) {
    const message = err.response?.data?.message || err.message || 'Registration failed';
    return rejectWithValue(message);
  }
});

export const restoreSession = createAsyncThunk('auth/restoreSession', async (_, { rejectWithValue }) => {
  const legacyToken = typeof localStorage !== 'undefined' ? Boolean(localStorage.getItem('homely_token')) : false;
  const hadSession = typeof localStorage !== 'undefined' &&
    (localStorage.getItem('homely_has_session') === '1' || legacyToken);
  // Clear legacy token from localStorage if present
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('homely_token');
  }

  // 1. Try restoring directly via /auth/me using the httpOnly accessToken cookie (no token rotation needed)
  try {
    const meRes = await api.get('/auth/me', {
      _skipAuthRefresh: true,
      withCredentials: true
    });
    if (meRes.data?.user) {
      persistSessionHint(meRes.data.user);
      return { restored: true, user: meRes.data.user };
    }
  } catch (meErr) {
    const meStatus = meErr?.response?.status;
    if (meStatus && meStatus !== 401 && meStatus !== 403) {
      // Preserve session hint on transient 429/502/503/504 or network glitches during server wakeup
      return rejectWithValue(null);
    }
    if (!meErr?.response) {
      return rejectWithValue(null);
    }
  }

  // 2. Access cookie missing/expired -> silently exchange the httpOnly refresh cookie
  try {
    const refreshCall = () => postRefreshWithRetry(api);
    const res =
      typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function'
        ? await navigator.locks.request('homexa_auth_refresh', { mode: 'exclusive' }, refreshCall)
        : await refreshCall();
    const token = res.data?.accessToken || res.data?.token;
    if (!token || !res.data?.user) {
      throw new Error('Invalid session response');
    }
    setAccessToken(token);
    persistSessionHint(res.data.user);
    return { restored: true, user: res.data.user };
  } catch (err) {
    const status = err?.response?.status;
    if (status === 401 || status === 403) {
      clearAuthTokens();
      if (!hadSession) {
        return { restored: false, user: null };
      }
      return rejectWithValue(
        err.response?.data?.message || 'Your session expired after inactivity. Please log in again.'
      );
    }
    // Preserve session hint on transient 429/502/503/504 or network glitches during server wakeup
    return rejectWithValue(null);
  }
});

export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  try {
    await api.post('/auth/logout', {}, { _skipAuthRefresh: true, withCredentials: true });
  } catch {
    // Always clear local session even if network fails
  } finally {
    clearAuthTokens();
  }
});

export const fetchProfile = createAsyncThunk('auth/profile', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/auth/profile');
    if (res.data?.success === false || !res.data?.user) {
      return rejectWithValue(res.data?.message || 'Failed to fetch profile');
    }
    return res.data.user;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to fetch profile');
  }
});

export const updateProfile = createAsyncThunk('auth/updateProfile', async (data, { rejectWithValue }) => {
  try {
    const res = await api.put('/auth/profile', data);
    if (res.data?.success === false || !res.data?.user) {
      return rejectWithValue({ message: res.data?.message || 'Update failed', errors: res.data?.errors || {} });
    }
    persistSessionHint(res.data.user);
    return res.data.user;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.message || 'Update failed',
      errors: err.response?.data?.errors || {}
    });
  }
});

export const uploadAvatar = createAsyncThunk('auth/uploadAvatar', async (file, { rejectWithValue }) => {
  try {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await api.post('/auth/avatar', formData);
    if (res.data?.success === false || !res.data?.user) {
      return rejectWithValue(res.data?.message || 'Avatar upload failed');
    }
    persistSessionHint(res.data.user);
    return res.data.user;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Avatar upload failed');
  }
});

export const changePassword = createAsyncThunk('auth/changePassword', async ({ currentPassword, newPassword, confirmPassword }, { rejectWithValue }) => {
  try {
    const payload = { currentPassword, newPassword };
    if (confirmPassword !== undefined) payload.confirmPassword = confirmPassword;
    const res = await api.put('/auth/password', payload);
    if (res.data?.success === false) {
      return rejectWithValue(res.data?.message || 'Password update failed');
    }
    const nextToken = res.data?.accessToken || res.data?.token;
    if (nextToken) {
      setAccessToken(nextToken);
    }
    return res.data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Password update failed');
  }
});

export const toggleWishlist = createAsyncThunk('auth/toggleWishlist', async (propertyId, { rejectWithValue }) => {
  try {
    const res = await api.post(`/auth/wishlist/${propertyId}`);
    return res.data.wishlist;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Wishlist update failed');
  }
});

const getInitialUser = () => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const hasSession = localStorage.getItem('homely_has_session') === '1';
    if (!hasSession) return null;
    const stored = localStorage.getItem('homely_user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: getInitialUser(),
    isAuthenticated: false,
    sessionChecking: true,
    sessionExpiredReason: null,
    loading: false,
    error: null
  },
  reducers: {
    logout: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.sessionChecking = false;
      state.sessionExpiredReason = null;
      clearAuthTokens();
    },
    sessionExpired: (state, action) => {
      state.user = null;
      state.isAuthenticated = false;
      state.sessionChecking = false;
      state.sessionExpiredReason = action.payload || 'Your session expired. Please log in again.';
      clearAuthTokens();
    },
    clearSessionExpiredReason: (state) => {
      state.sessionExpiredReason = null;
    },
    clearError: (state) => {
      state.error = null;
    },
    setUser: (state, action) => {
      state.user = action.payload;
      state.isAuthenticated = Boolean(action.payload);
      state.sessionChecking = false;
      state.sessionExpiredReason = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.isAuthenticated = true;
        state.sessionChecking = false;
        state.sessionExpiredReason = null;
      })
      .addCase(loginUser.rejected, (state, action) => { state.loading = false; state.error = action.payload; })

      .addCase(registerUser.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.isAuthenticated = true;
        state.sessionChecking = false;
        state.sessionExpiredReason = null;
      })
      .addCase(registerUser.rejected, (state, action) => { state.loading = false; state.error = action.payload; })

      .addCase(restoreSession.pending, (state) => {
        state.sessionChecking = true;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.sessionChecking = false;
        if (action.payload?.restored && action.payload.user) {
          state.user = action.payload.user;
          state.isAuthenticated = true;
          state.sessionExpiredReason = null;
        } else {
          state.user = null;
          state.isAuthenticated = false;
        }
      })
      .addCase(restoreSession.rejected, (state, action) => {
        state.sessionChecking = false;
        // On transient wakeup errors (payload === null), keep the cached UI hint so the user isn't kicked out
        if (action.payload !== null) {
          state.user = null;
          state.sessionExpiredReason =
            action.payload === undefined ? 'Your session expired. Please log in again.' : action.payload;
        } else {
          state.sessionExpiredReason = null;
        }
        state.isAuthenticated = false;
      })

      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.sessionChecking = false;
        state.sessionExpiredReason = null;
      })

      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
        persistSessionHint(action.payload);
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.user = action.payload;
        persistSessionHint(action.payload);
      })
      .addCase(uploadAvatar.fulfilled, (state, action) => {
        state.user = action.payload;
        persistSessionHint(action.payload);
      })
      .addCase(toggleWishlist.fulfilled, (state, action) => {
        if (state.user) {
          state.user.wishlist = action.payload;
          persistSessionHint(state.user);
        }
      });
  }
});

export const { logout, sessionExpired, clearSessionExpiredReason, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
