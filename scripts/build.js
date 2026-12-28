import fs from 'fs';
import { execSync } from 'child_process';

const hasNodeModules = fs.existsSync('frontend/node_modules');
if (!hasNodeModules) {
  console.log('📦 Installing frontend dependencies...');
  execSync('npm --prefix frontend install', { stdio: 'inherit' });
} else {
  console.log('📦 Frontend dependencies already installed.');
}

console.log('⚡ Building frontend with Vite...');
execSync('npm --prefix frontend run build', { stdio: 'inherit' });

console.log('📂 Syncing build output to root dist directory...');
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true, force: true });
}
fs.cpSync('frontend/dist', 'dist', { recursive: true });

// Copy _worker.js into dist so Cloudflare Pages uses Worker routing instead of Pages Functions
console.log('⚙️  Copying _worker.js into dist for Cloudflare Pages Worker routing...');
fs.copyFileSync('deploy/worker.js', 'dist/_worker.js');

// Remove any legacy _redirects (Cloudflare Workers rejects `/* /index.html 200` with code 100324);
// `deploy/worker.js` handles SPA fallback, 301 redirects, and real 404s for both Workers and Pages.
if (fs.existsSync('dist/_redirects')) {
  fs.rmSync('dist/_redirects', { force: true });
}

// Prevent Cloudflare Workers Static Assets (`wrangler deploy`) from uploading `_worker.js` as a public asset
fs.writeFileSync('dist/.assetsignore', '_worker.js\n', 'utf8');

console.log('✅ Build completed successfully for Cloudflare Pages / Workers!');
