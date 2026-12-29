import multer from 'multer';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

export const MIME_TO_EXT = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
});

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_FILES_PER_REQUEST = 10;

const BLOCKED_EXT_RE = /\.(svgz?|xml|x?html?|js|mjs|cjs|php|phtml|asp|aspx|jsp|sh|exe|bat|cmd)$/i;
const DANGEROUS_PREFIX_RE = /^\s*(<\?xml|<!doctype|<svg|<html|<script|<iframe|<object|<embed)/i;

const createUploadError = (message, statusCode = 400, code = 'INVALID_IMAGE_TYPE') => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
};

/**
 * Inspect raw binary magic bytes to verify the actual image format.
 * Never trust the client-supplied Content-Type header or filename extension alone.
 */
export const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // Explicitly block SVG / HTML / XML payloads even if disguised with a spoofed MIME header
  const headText = buffer.subarray(0, 512).toString('utf8').replace(/^\uFEFF/, '');
  if (DANGEROUS_PREFIX_RE.test(headText) || /<svg[\s>]/i.test(headText)) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: MIME_TO_EXT['image/jpeg'] };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: MIME_TO_EXT['image/png'] };
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buffer.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { mime: 'image/gif', ext: MIME_TO_EXT['image/gif'] };
  }

  // WebP: RIFF????WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { mime: 'image/webp', ext: MIME_TO_EXT['image/webp'] };
  }

  return null;
};

const normalizeDeclaredMime = (mime) => {
  const lowered = String(mime || '').trim().toLowerCase();
  if (lowered === 'image/jpg') return 'image/jpeg';
  return lowered;
};

const fileFilter = (req, file, cb) => {
  const declaredMime = normalizeDeclaredMime(file?.mimetype);
  const originalName = String(file?.originalname || '').trim();

  if (declaredMime === 'image/svg+xml' || /\.svgz?$/i.test(originalName)) {
    return cb(
      createUploadError('SVG files are not allowed. Please upload JPEG, PNG, WebP, or GIF images.'),
      false
    );
  }

  if (BLOCKED_EXT_RE.test(originalName)) {
    return cb(
      createUploadError('Unsupported file extension. Only JPEG, PNG, WebP, and GIF images are allowed.'),
      false
    );
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(declaredMime)) {
    return cb(
      createUploadError('Only JPEG, PNG, WebP, and GIF image files are allowed.'),
      false
    );
  }

  return cb(null, true);
};

const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_REQUEST
  }
});

export const avatarUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1
  }
});

/**
 * Post-multer middleware validating file buffer magic bytes, size, and MIME consistency.
 * Attaches verifiedMime and verifiedExt from the allowlist map onto each file object.
 */
export const validateUploadedImages = (req, res, next) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);

  if (files.length === 0) return next();

  for (const file of files) {
    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      return next(createUploadError('Uploaded image file is empty.'));
    }

    if (file.buffer.length > MAX_FILE_SIZE_BYTES) {
      return next(createUploadError('Each photo must be 5MB or smaller.', 413, 'LIMIT_FILE_SIZE'));
    }

    const detected = detectImageType(file.buffer);
    if (!detected || !ALLOWED_IMAGE_MIME_TYPES.has(detected.mime)) {
      return next(
        createUploadError('Invalid image file content. Only real JPEG, PNG, WebP, and GIF files are allowed.')
      );
    }

    const declaredMime = normalizeDeclaredMime(file.mimetype);
    if (declaredMime && declaredMime !== detected.mime) {
      return next(
        createUploadError('Image file content does not match the declared file type.')
      );
    }

    file.verifiedMime = detected.mime;
    file.verifiedExt = detected.ext;
  }

  return next();
};

export default upload;
