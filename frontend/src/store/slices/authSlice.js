import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { setAccessToken, getAccessToken, clearAuthTokens, clearLegacyAuthStorage } from '../../api/axios.js';

export const loginUser = createAsyncThunk('auth/login', async ({ email, password }, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/login', { email, password });
    const token = res.data.accessToken || res.data.token;
    clearLegacyAuthStorage();
    setAccessToken(token);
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
    clearLegacyAuthStorage();
    setAccessToken(token);
    return res.data;
  } catch (err) {
    const message = err.response?.data?.message || err.message || 'Registration failed';
    return rejectWithValue(message);
  }
});

// Ephemeral in-memory auth: never restore sessions from storage or cookies
export const restoreSession = createAsyncThunk('auth/restoreSession', async () => {
  clearLegacyAuthStorage();
  return { restored: false, user: null };
});

export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  const token = getAccessToken();
  try {
    await api.post(
      '/auth/logout',
      token ? { token } : {},
      {
        _skipAuthRefresh: true,
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      }
    );
  } catch {
    // Always clear local in-memory session even if network fails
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

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    sessionChecking: false,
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

      .addCase(restoreSession.fulfilled, (state) => {
        state.sessionChecking = false;
        state.user = null;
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
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(uploadAvatar.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(toggleWishlist.fulfilled, (state, action) => {
        if (state.user) {
          state.user.wishlist = action.payload;
        }
      });
  }
});

export const { logout, sessionExpired, clearSessionExpiredReason, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
