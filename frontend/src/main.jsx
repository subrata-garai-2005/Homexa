import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store/store';
import { injectStore } from './api/axios';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import App from './App';
import './index.css';

injectStore(store);

// Silence verbose logs in production but preserve error/warn for monitoring
if (import.meta.env.PROD) {
  console.log = () => {};
  console.info = () => {};
  console.debug = () => {};
  // console.warn and console.error are intentionally kept so runtime errors remain visible
}

// Suppress benign browser extension content script communication errors
// and recover cleanly once if a deploy swapped hashed JS chunks while a tab was open.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const msg = event?.reason?.message || String(event?.reason || '');
    if (
      msg.includes('Could not establish connection') ||
      msg.includes('Receiving end does not exist') ||
      msg.includes('message channel closed')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation?.();
    }
  });

  window.addEventListener('vite:preloadError', (event) => {
    const reloadKey = 'homexa_chunk_reload_at';
    const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
    if (!lastReload || Date.now() - lastReload > 15000) {
      event.preventDefault();
      sessionStorage.setItem(reloadKey, String(Date.now()));
      window.location.reload();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <AuthProvider>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </AuthProvider>
    </Provider>
  </React.StrictMode>
);
