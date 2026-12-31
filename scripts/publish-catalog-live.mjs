import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const dotenv = (await import(pathToFileURL(path.join(ROOT, 'backend', 'node_modules', 'dotenv', 'lib', 'main.js')).href)).default;
dotenv.config({ path: path.join(ROOT, 'backend', '.env') });

const API_BASE = (process.env.HOMEXA_API_BASE || 'https://homexa.subratadev.workers.dev').replace(/\/+$/, '');
const parsedApiBase = new URL(API_BASE);
const isLocalHttp =
  parsedApiBase.protocol === 'http:' &&
  (parsedApiBase.hostname === 'localhost' || parsedApiBase.hostname === '127.0.0.1');
if (parsedApiBase.protocol !== 'https:' && !isLocalHttp) {
  throw new Error(`Refusing non-HTTPS HOMEXA_API_BASE: ${API_BASE}`);
}
const REQUEST_TIMEOUT_MS = 30000;
const STAGING_DIR = path.resolve(process.argv[2] || path.join(ROOT, 'staging', 'stays'));
const CATALOG_PATH = path.join(ROOT, 'scripts', 'property-image-catalog.json');

const resolveInsideDir = (baseDir, ...parts) => {
  const base = path.resolve(baseDir);
  for (const part of parts) {
    if (!part || typeof part !== 'string' || path.isAbsolute(part) || part.split(/[\\/]+/).includes('..')) {
      throw new Error(`Unsafe catalog path segment: ${String(part)}`);
    }
  }
  const target = path.resolve(base, ...parts);
  if (target !== base && !target.startsWith(`${base}${path.sep}`)) {
    throw new Error(`Catalog path escapes staging directory: ${target}`);
  }
  return target;
};

const loginAsAdminHost = async () => {
  const email = String(process.env.ADMIN_EMAIL || '').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env');
  }
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.accessToken) {
    throw new Error(`Login failed (${res.status}): ${data.message || 'unknown error'}`);
  }
  return data.accessToken;
};

const fetchExistingTitles = async (token) => {
  const titles = new Map();
  let page = 1;
  while (page <= 10) {
    const res = await fetch(`${API_BASE}/api/properties?limit=50&page=${page}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data.properties)) break;
    for (const p of data.properties) {
      titles.set(String(p.title || '').trim().toLowerCase(), p);
    }
    if (page >= (data.pagination?.pages || 1)) break;
    page += 1;
  }
  return titles;
};

const main = async () => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const token = await loginAsAdminHost();
  const existing = await fetchExistingTitles(token);

  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (const listing of catalog.listings) {
    const key = String(listing.title || '').trim().toLowerCase();
    if (existing.has(key)) {
      console.log(`[SKIP] Already live: ${listing.title} (${listing.category})`);
      skipped += 1;
      continue;
    }

    const files = [];
    for (const photo of listing.photos) {
      const fp = resolveInsideDir(STAGING_DIR, listing.category, listing.slug, photo.fileName);
      if (!fs.existsSync(fp)) {
        console.warn(`[MISSING] ${listing.category}/${listing.slug}/${photo.fileName}`);
        continue;
      }
      files.push({ fp, fileName: photo.fileName, buf: fs.readFileSync(fp) });
    }

    if (files.length < listing.photos.length) {
      console.error(`[ABORT_LISTING] ${listing.title}: found ${files.length}/${listing.photos.length} WebP files`);
      failed += 1;
      continue;
    }

    const formData = new FormData();
    formData.append('title', listing.title);
    formData.append('description', listing.description);
    formData.append('address', listing.location.address);
    formData.append('city', listing.location.city);
    formData.append('state', listing.location.state);
    formData.append('country', listing.location.country || 'India');
    formData.append('zipCode', listing.location.zipCode || '');
    formData.append('lat', String(listing.location.coordinates.lat));
    formData.append('lng', String(listing.location.coordinates.lng));
    formData.append('price', String(listing.price));
    formData.append('priceUnit', listing.priceUnit || 'night');
    formData.append('propertyType', listing.category);
    formData.append('amenities', JSON.stringify(listing.amenities || []));
    formData.append('bedrooms', String(listing.bedrooms || 1));
    formData.append('beds', String(listing.beds || 1));
    formData.append('bathrooms', String(listing.bathrooms || 1));
    formData.append('maxGuests', String(listing.maxGuests || 2));

    for (const f of files) {
      formData.append('images', new Blob([f.buf], { type: 'image/webp' }), f.fileName);
    }

    const res = await fetch(`${API_BASE}/api/properties`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      console.error(`[ERR] ${listing.title} (${res.status}): ${data.message || 'failed'}`);
      failed += 1;
      continue;
    }

    created += 1;
    console.log(`[CREATED] ${listing.category} | ${listing.title} | ${data.property?.images?.length || 0} ImageKit photos | id=${data.property?._id}`);
  }

  console.log(`\nPublish summary — Created: ${created} | Skipped: ${skipped} | Failed: ${failed}`);

  // Verify live counts across all 7 filter bar categories
  console.log('\nLive filter-bar verification:');
  const categories = ['apartment', 'house', 'villa', 'cabin', 'beachfront', 'luxury', 'unique'];
  for (const cat of categories) {
    const res = await fetch(`${API_BASE}/api/properties?propertyType=${cat}&limit=50`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.properties) ? data.properties : [];
    const totalImages = list.reduce((sum, p) => sum + (p.images?.length || 0), 0);
    console.log(`  ${cat.padEnd(11)} -> ${list.length} listings, ${totalImages} ImageKit images`);
  }
};

main().catch((err) => {
  console.error('Publish failed:', err.message);
  process.exit(1);
});
