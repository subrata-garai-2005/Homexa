import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isSafeImageUrl,
  optimizeImageKitUrl,
  extractImageUrl,
  validateImageFile,
  handleImageFallback,
  getListingImageAlt,
  getInitials
} from '../src/utils/media.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('isSafeImageUrl and extractImageUrl enforce https:// or safe /assets/* and never produce [object Object]', () => {
  assert.equal(isSafeImageUrl('https://ik.imagekit.io/demo/villa.webp'), true);
  assert.equal(isSafeImageUrl('/assets/stays/goa-infinity-villa.webp'), true);

  assert.equal(isSafeImageUrl('http://example.com/villa.jpg'), false);
  assert.equal(isSafeImageUrl('//evil.com/villa.jpg'), false);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;utf8,<svg/>'), false);
  assert.equal(isSafeImageUrl('data:image/png;base64,abc'), false);
  assert.equal(isSafeImageUrl('/assets/../etc/passwd'), false);
  assert.equal(isSafeImageUrl('/assets/logo.svg'), false);

  assert.equal(extractImageUrl({ url: 'https://ik.imagekit.io/demo/a.webp' }, '/assets/stays/fallback.jpg'), 'https://ik.imagekit.io/demo/a.webp');
  assert.equal(extractImageUrl({ notUrl: true }, '/assets/stays/fallback.jpg'), '/assets/stays/fallback.jpg');
  assert.equal(extractImageUrl('javascript:alert(1)', '/assets/stays/fallback.jpg'), '/assets/stays/fallback.jpg');
  assert.equal(extractImageUrl({}, '/assets/stays/fallback.jpg').includes('[object Object]'), false);
});

test('validateImageFile blocks SVG, non-images, empty files, and >5MB files', () => {
  assert.equal(validateImageFile({ name: 'photo.webp', type: 'image/webp', size: 120_000 }).valid, true);
  assert.equal(validateImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: 200_000 }).valid, true);
  assert.equal(validateImageFile({ name: 'photo.svg', type: 'image/svg+xml', size: 1200 }).valid, false);
  assert.equal(validateImageFile({ name: 'evil.svg', type: 'image/png', size: 1200 }).valid, false);
  assert.equal(validateImageFile({ name: 'script.js', type: 'text/javascript', size: 500 }).valid, false);
  assert.equal(validateImageFile({ name: 'big.png', type: 'image/png', size: 6 * 1024 * 1024 }).valid, false);
  assert.equal(validateImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid, false);
});

test('handleImageFallback tracks failed src instead of a permanent boolean flag', () => {
  const img = {
    src: '/assets/stays/broken-1.webp',
    dataset: {},
    getAttribute(name) {
      return name === 'src' ? this.src : null;
    }
  };

  const handler = handleImageFallback('/assets/stays/default.jpg');
  handler({ currentTarget: img });
  assert.equal(img.src, '/assets/stays/default.jpg');
  assert.equal(img.dataset.failedSrc, '/assets/stays/broken-1.webp');

  // Reused <img> node switches to a second broken URL — fallback must run again!
  img.src = '/assets/stays/broken-2.webp';
  handler({ currentTarget: img });
  assert.equal(img.src, '/assets/stays/default.jpg');
  assert.equal(img.dataset.failedSrc, '/assets/stays/broken-2.webp');

  // Fallback image itself failing must not loop
  img.src = '/assets/stays/default.jpg';
  handler({ currentTarget: img });
  assert.equal(img.src, '/assets/stays/default.jpg');
});

test('getListingImageAlt and getInitials produce clean accessible labels', () => {
  assert.equal(
    getListingImageAlt({ title: 'Cedar Retreat', propertyType: 'cabin', location: { city: 'Manali' } }, 0),
    'Cedar Retreat (cabin) in Manali — photo 1'
  );
  assert.equal(getInitials('Subrata Garai'), 'SG');
  assert.equal(getInitials('!@#'), 'U');
});

test('140-image catalog manifest defines 7 categories x 4 listings x 5 unique SEO WebP filenames', () => {
  const catalogPath = path.resolve(__dirname, '../../scripts/property-image-catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const categories = new Set(catalog.listings.map((l) => l.category));
  assert.equal(categories.size, 7);
  assert.equal(catalog.listings.length, 28);

  const allFileNames = new Set();
  for (const listing of catalog.listings) {
    assert.equal(listing.photos.length, 5, `Expected 5 photos for ${listing.slug}`);
    for (const photo of listing.photos) {
      assert.match(photo.fileName, /^[a-z0-9-]+\.webp$/);
      assert.ok(photo.alt && photo.alt.length >= 15);
      allFileNames.add(photo.fileName);
    }
  }
  assert.equal(allFileNames.size, 140);
});

test('optimizeImageKitUrl appends WebP resize transform only for ik.imagekit.io URLs without existing tr', () => {
  const rawIk = 'https://ik.imagekit.io/nbdqh0wmzu/homexa/properties/sample_0';
  assert.equal(
    optimizeImageKitUrl(rawIk, { width: 800, quality: 78 }),
    'https://ik.imagekit.io/nbdqh0wmzu/homexa/properties/sample_0?tr=w-800%2Cq-78%2Cf-webp'
  );
  assert.equal(
    extractImageUrl({ url: rawIk }, '/assets/stays/fallback.jpg', { width: 800, quality: 78 }),
    'https://ik.imagekit.io/nbdqh0wmzu/homexa/properties/sample_0?tr=w-800%2Cq-78%2Cf-webp'
  );
  assert.equal(
    optimizeImageKitUrl('https://ik.imagekit.io/nbdqh0wmzu/tr:n-ik_ml_thumbnail/sample_0', { width: 800 }),
    'https://ik.imagekit.io/nbdqh0wmzu/tr:n-ik_ml_thumbnail/sample_0'
  );
  assert.equal(
    optimizeImageKitUrl('/assets/stays/goa-infinity-villa.webp', { width: 800 }),
    '/assets/stays/goa-infinity-villa.webp'
  );
});
