// Always use same-origin /api — Worker handles both static files and API proxy
import axios from 'axios';

let storeInstance = null;

export const injectStore = (store) => {
  storeInstance = store;
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: false,
  headers: {
    'Content-Type': 'application/json'
  }
});

const isTokenExpired = (token) => {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (!payload.exp) return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
};

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('homely_token');
    if (token) {
      if (isTokenExpired(token)) {
        localStorage.removeItem('homely_token');
        localStorage.removeItem('homely_user');
        if (storeInstance) {
          storeInstance.dispatch({ type: 'auth/logout' });
        }
      } else {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const status = error.response?.status;
    const isGet = (config?.method || '').toLowerCase() === 'get';
    const isTransientColdStart = !error.response || status === 502 || status === 503 || status === 504;

    if (import.meta.env.PROD && isGet && config && isTransientColdStart && !config._retriedColdStart) {
      config._retriedColdStart = true;
      await new Promise((r) => setTimeout(r, 1500));
      return api.request(config);
    }

    if (error.response?.status === 502 || error.response?.status === 503) {
      if (!error.response.data || typeof error.response.data !== 'object') {
        error.response.data = {};
      }
      if (!error.response.data.message) {
        error.response.data.message = 'Backend server is offline or starting up. Please ensure your backend is running on port 5000.';
      }
    }

    if (error.response?.status === 429) {
      const rawText = typeof error.response.data === 'string' ? error.response.data.trim() : '';
      if (!error.response.data || typeof error.response.data !== 'object') {
        error.response.data = {};
      }
      const retryAfter = error.response.headers?.['retry-after'];
      const defaultMsg = retryAfter
        ? `Rate limit exceeded. Please wait ${retryAfter} seconds before trying again.`
        : (error.response.data.message || (!rawText.startsWith('<') && rawText) || 'Too many requests. Please slow down and try again in a moment.');
      error.response.data.message = defaultMsg;
      error.message = defaultMsg;
    }

    if (error.response?.status === 401) {
      const isAuthRoute = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register');
      if (!isAuthRoute) {
        localStorage.removeItem('homely_token');
        localStorage.removeItem('homely_user');
        if (storeInstance) {
          storeInstance.dispatch({ type: 'auth/logout' });
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
