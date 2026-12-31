import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const googleVerification = (env.VITE_GOOGLE_SITE_VERIFICATION || '').trim()

  return {
    plugins: [
      react(),
      {
        name: 'homexa-seo-env-tags',
        transformIndexHtml(html) {
          if (!googleVerification) return html
          const escaped = googleVerification
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
          const tag = `<meta name="google-site-verification" content="${escaped}" />`
          if (/<meta\s+name=["']google-site-verification["']/i.test(html)) {
            return html.replace(/<meta\s+name=["']google-site-verification["'][^>]*>/i, tag)
          }
          return html.replace(
            '</head>',
            `  ${tag}\n</head>`
          )
        }
      }
    ],
    build: {
    sourcemap: false,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter((dep) => !dep.includes('vendor-leaflet'))
      }
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('leaflet')) return 'vendor-leaflet';
            if (id.includes('react-icons')) return 'vendor-icons';
            if (id.includes('react-router-dom') || id.includes('@reduxjs/toolkit') || id.includes('react-redux')) {
              return 'vendor-react';
            }
          }
        }
      }
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            console.warn('[Vite Proxy] Backend connection failed at http://127.0.0.1:5000. Is the backend server running?');
            if (res && !res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                success: false,
                message: 'Backend server is offline. Please start the backend with "npm run dev" in the backend folder (or "npm run dev" from root).'
              }));
            }
          });
        }
      }
    }
  }
  }
})

