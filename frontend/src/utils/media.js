export const ALLOWED_IMAGE_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

export const ALLOWED_IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(',');
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_PROPERTY_IMAGES = 10;

const BLOCKED_UPLOAD_EXT_RE = /\.(svgz?|xml|x?html?|js|mjs|cjs|php|asp|aspx|jsp)$/i;
const DISALLOWED_URL_SCHEME_RE = /^(javascript|vbscript|data|blob|file|ftp):/i;
const hasControlOrWhitespace = (str) => {
  if (/\s/.test(str)) return true;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
};
const SAFE_LOCAL_ASSET_RE = /^\/assets\/[a-zA-Z0-9/_\-.]+$/;
const BLOCKED_SVG_PATH_RE = /\.svgz?$/i;

export const STAY_IMAGES = [
  '/assets/stays/goa-infinity-villa.webp',
  '/assets/stays/manali-cedar-cabin.webp',
  '/assets/stays/mumbai-sea-penthouse.jpg',
  '/assets/stays/jaipur-heritage-haveli.jpg',
  '/assets/stays/srinagar-dal-houseboat.jpg',
  '/assets/stays/udaipur-lake-villa.jpg',
  '/assets/stays/kerala-backwater-villa.webp',
  '/assets/stays/wayanad-bamboo-treehouse.jpg',
  '/assets/stays/bangalore-garden-home.jpg',
  '/assets/stays/jodhpur-sandstone-courtyard.webp'
];

export const LOCAL_MEDIA = {
  heroGoa: '/assets/stays/goa-infinity-villa.webp',
  aboutJaipur: '/assets/stays/jaipur-heritage-haveli.jpg',
  servicesManali: '/assets/stays/manali-cedar-cabin.webp',
  keralaBackwater: '/assets/stays/kerala-backwater-villa.webp',
  notFoundCabin: '/assets/notfound-cabin.webp',
  defaultStay: '/assets/stays/bangalore-garden-home.jpg',
  logo: '/assets/logo.png',
  ogCover: '/assets/og-cover.jpg'
};

const FALLBACK_POOL = STAY_IMAGES;

export const getFallbackImageByKey = (key = '') => {
  const str = String(key || '');
  if (!str) return LOCAL_MEDIA.defaultStay;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_POOL[hash % FALLBACK_POOL.length];
};

/**
 * Validate whether an image URL is safe to render in <img src>.
 * Allows only https:// URLs (no credentials, no SVG) or safe single-slash /assets/... paths.
 * Rejects javascript:, data:, blob:, http://, and protocol-relative (//) URLs.
 */
export const isSafeImageUrl = (value, { allowLocalAsset = true } = {}) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (hasControlOrWhitespace(trimmed) || trimmed.includes('\\')) return false;
  if (DISALLOWED_URL_SCHEME_RE.test(trimmed)) return false;
  if (trimmed.startsWith('//')) return false;

  if (trimmed.startsWith('/')) {
    if (!allowLocalAsset) return false;
    return SAFE_LOCAL_ASSET_RE.test(trimmed) && !trimmed.includes('..') && !BLOCKED_SVG_PATH_RE.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    if (BLOCKED_SVG_PATH_RE.test(parsed.pathname)) return false;
    return true;
  } catch {
    return false;
  }
};

/**
 * Append ImageKit on-the-fly resize & WebP transforms so huge 5MB+ raw host uploads
 * load as fast ~60-200 KB WebP images without modifying stored database URLs.
 */
export const optimizeImageKitUrl = (url, { width, quality = 78 } = {}) => {
  if (!url || !width) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'ik.imagekit.io') {
      return url;
    }
    if (parsed.pathname.includes('/tr:') || parsed.searchParams.has('tr')) {
      return url;
    }
    const safeWidth = Math.min(Math.max(Math.floor(Number(width)), 80), 2000);
    const safeQuality = Math.min(Math.max(Math.floor(Number(quality)), 40), 92);
    parsed.searchParams.set('tr', `w-${safeWidth},q-${safeQuality},f-webp`);
    return parsed.toString();
  } catch {
    return url;
  }
};

/**
 * Safely extract a validated image URL from either a string or an { url } object.
 * Guarantees "[object Object]" and unsafe URL schemes are never returned.
 * Optionally applies ImageKit resize/WebP transforms when `options.width` is provided.
 */
export const extractImageUrl = (raw, fallback = LOCAL_MEDIA.defaultStay, options = undefined) => {
  const candidate = typeof raw === 'string'
    ? raw
    : (raw && typeof raw === 'object' && typeof raw.url === 'string' ? raw.url : '');
  const trimmed = candidate.trim();
  if (isSafeImageUrl(trimmed, options)) {
    return options?.width ? optimizeImageKitUrl(trimmed, options) : trimmed;
  }
  return fallback;
};

export const getPropertyImageUrl = (property, index = 0) => {
  const fallback = getFallbackImageByKey(property?._id || property?.title || index);
  const raw = property?.images?.[index];
  return extractImageUrl(raw, fallback);
};

export const getListingImageAlt = (property, index = 0, label = '') => {
  const title = String(property?.title || 'Verified stay').trim();
  const city = String(property?.location?.city || '').trim();
  const type = String(property?.propertyType || '').trim();
  const locPart = city ? ` in ${city}` : '';
  const typePart = type && !title.toLowerCase().includes(type.toLowerCase()) ? ` (${type})` : '';
  const suffix = label ? ` — ${label}` : ` — photo ${index + 1}`;
  return `${title}${typePart}${locPart}${suffix}`;
};

export const validateImageFile = (file) => {
  if (!file || typeof file.name !== 'string') {
    return { valid: false, reason: 'Invalid file selected.' };
  }
  const type = String(file.type || '').trim().toLowerCase();
  const normalizedType = type === 'image/jpg' ? 'image/jpeg' : type;

  if (normalizedType === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) {
    return { valid: false, reason: 'SVG files are not allowed. Use JPEG, PNG, WebP, or GIF.' };
  }
  if (BLOCKED_UPLOAD_EXT_RE.test(file.name) || !ALLOWED_IMAGE_TYPES.includes(normalizedType)) {
    return { valid: false, reason: 'Only JPEG, PNG, WebP, and GIF images are allowed.' };
  }
  if (!file.size || file.size <= 0) {
    return { valid: false, reason: 'Selected image file is empty.' };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { valid: false, reason: 'Each photo must be 5MB or smaller.' };
  }
  return { valid: true };
};

/**
 * Fallback error handler that tracks the exact failed src URL instead of a permanent boolean flag.
 * Reused <img> nodes (carousels, lightboxes, cinema tours) keep working on subsequent URLs.
 */
export const handleImageFallback = (fallbackSrc = LOCAL_MEDIA.defaultStay) => (e) => {
  const img = e.currentTarget;
  const currentAttr = img.getAttribute('src') || '';
  const currentSrc = currentAttr || img.currentSrc || img.src || '';
  if (!fallbackSrc || currentSrc === fallbackSrc || img.dataset.failedSrc === currentSrc) {
    return;
  }
  img.dataset.failedSrc = currentSrc;
  img.src = fallbackSrc;
};

export const getInitials = (name = 'User') => {
  const cleaned = String(name || 'User').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const rawInitials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase();
  return rawInitials.replace(/[^A-Z0-9]/g, '') || 'U';
};

/**
 * Deprecated SVG data URI helper retained as an empty string so CSP can block data:image/svg+xml.
 * Use the <Avatar /> component (CSS initials fallback) instead.
 */
export const getAvatarDataUri = () => '';
