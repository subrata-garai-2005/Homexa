export const MAX_PROPERTY_IMAGES = 10;
export const MAX_IMAGE_URL_LENGTH = 2048;

const DISALLOWED_SCHEME_RE = /^(javascript|vbscript|data|blob|file|ftp):/i;
const CONTROL_OR_WS_RE = /[\u0000-\u001f\u007f\s]/;
const SAFE_LOCAL_ASSET_RE = /^\/assets\/[a-zA-Z0-9/_\-.]+$/;
const BLOCKED_SVG_PATH_RE = /\.svgz?$/i;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

export const validateImageUrl = (value, { allowLocalAsset = true } = {}) => {
  if (typeof value !== 'string') {
    return { valid: false, message: 'Image URL must be a string.' };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: 'Image URL cannot be empty.' };
  }

  if (trimmed.length > MAX_IMAGE_URL_LENGTH) {
    return { valid: false, message: `Image URL cannot exceed ${MAX_IMAGE_URL_LENGTH} characters.` };
  }

  if (CONTROL_OR_WS_RE.test(trimmed) || trimmed.includes('\\')) {
    return { valid: false, message: 'Image URL contains invalid characters.' };
  }

  if (DISALLOWED_SCHEME_RE.test(trimmed)) {
    return { valid: false, message: 'Unsafe image URL scheme is not allowed. Use https:// URLs only.' };
  }

  if (trimmed.startsWith('//')) {
    return { valid: false, message: 'Protocol-relative (//) image URLs are not allowed.' };
  }

  if (trimmed.startsWith('/')) {
    if (!allowLocalAsset) {
      return { valid: false, message: 'Image URL must start with https://.' };
    }
    if (!SAFE_LOCAL_ASSET_RE.test(trimmed) || trimmed.includes('..')) {
      return { valid: false, message: 'Local image paths must be safe /assets/... paths.' };
    }
    if (BLOCKED_SVG_PATH_RE.test(trimmed)) {
      return { valid: false, message: 'SVG image paths are not allowed.' };
    }
    return { valid: true, value: trimmed };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, message: 'Please enter a valid https:// image URL.' };
  }

  if (parsed.protocol === 'http:') {
    return { valid: false, message: 'Insecure http:// image URLs are not allowed. Use https://.' };
  }

  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    return { valid: false, message: 'Image URL must use https://.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, message: 'Image URL must not include embedded credentials.' };
  }

  if (BLOCKED_SVG_PATH_RE.test(parsed.pathname)) {
    return { valid: false, message: 'SVG image URLs are not allowed.' };
  }

  return { valid: true, value: parsed.toString() };
};

export const sanitizePropertyImagesInput = (rawImages, { maxImages = MAX_PROPERTY_IMAGES } = {}) => {
  let parsed = rawImages;
  if (typeof rawImages === 'string') {
    try {
      parsed = JSON.parse(rawImages);
    } catch {
      return { valid: false, message: 'Invalid images JSON format.' };
    }
  }

  if (!Array.isArray(parsed)) {
    return { valid: false, message: 'Images must be an array of { url } objects.' };
  }

  if (parsed.length > maxImages) {
    return { valid: false, message: `Maximum ${maxImages} images allowed per property.` };
  }

  const sanitized = [];
  for (const item of parsed) {
    if (!isPlainObject(item) || typeof item.url !== 'string') {
      return {
        valid: false,
        message: 'Each image entry must be an object with a valid { url } property.'
      };
    }

    const check = validateImageUrl(item.url, { allowLocalAsset: true });
    if (!check.valid) {
      return { valid: false, message: check.message };
    }

    // Explicitly retain only the sanitized { url } shape (strip arbitrary client keys)
    sanitized.push({ url: check.value });
  }

  return { valid: true, images: sanitized };
};
