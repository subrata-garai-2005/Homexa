import ImageKit from 'imagekit';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MIME_TO_EXT,
  detectImageType
} from '../middleware/upload.js';
import { logger } from '../utils/logger.js';

let imagekit = null;
let cachedKeySignature = '';

const DEFAULT_IMAGEKIT_ORIGIN = 'https://ik.imagekit.io';

export const getMissingImageKitVars = () => {
  const missing = [];
  if (!String(process.env.IMAGEKIT_PUBLIC_KEY || '').trim()) missing.push('IMAGEKIT_PUBLIC_KEY');
  if (!String(process.env.IMAGEKIT_PRIVATE_KEY || '').trim()) missing.push('IMAGEKIT_PRIVATE_KEY');
  if (!String(process.env.IMAGEKIT_URL_ENDPOINT || '').trim()) missing.push('IMAGEKIT_URL_ENDPOINT');
  return missing;
};

export const getImageKitOrigin = () => {
  const rawEndpoint = String(process.env.IMAGEKIT_URL_ENDPOINT || '').trim();
  if (!rawEndpoint) return DEFAULT_IMAGEKIT_ORIGIN;
  try {
    const parsed = new URL(rawEndpoint);
    if (parsed.protocol === 'https:' && parsed.hostname) {
      return parsed.origin;
    }
  } catch {
    // Fall back to default ImageKit origin
  }
  return DEFAULT_IMAGEKIT_ORIGIN;
};

const validateEndpointUrl = (urlEndpoint) => {
  let parsed;
  try {
    parsed = new URL(urlEndpoint);
  } catch {
    throw new Error('IMAGEKIT_URL_ENDPOINT must be a valid https:// URL.');
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    throw new Error('IMAGEKIT_URL_ENDPOINT must use https://.');
  }
  return urlEndpoint.replace(/\/+$/, '');
};

export const getImageKit = () => {
  const missing = getMissingImageKitVars();
  if (missing.length > 0) {
    const message = `Missing ImageKit configuration: ${missing.join(', ')}.`;
    if (process.env.NODE_ENV === 'production') {
      logger.error(message);
      throw new Error(message);
    }
    throw new Error(`${message} Configure IMAGEKIT_* environment variables to upload images.`);
  }

  const publicKey = process.env.IMAGEKIT_PUBLIC_KEY.trim();
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY.trim();
  const urlEndpoint = validateEndpointUrl(process.env.IMAGEKIT_URL_ENDPOINT.trim());
  const signature = `${publicKey}|${urlEndpoint}`;

  if (imagekit && cachedKeySignature === signature) return imagekit;

  imagekit = new ImageKit({
    publicKey,
    privateKey,
    urlEndpoint
  });
  cachedKeySignature = signature;
  return imagekit;
};

const sanitizeFileBaseName = (rawName = '') => {
  const stripped = String(rawName || '')
    .replace(/[\\/]+/g, '_')
    .replace(/\.[a-z0-9]{1,8}$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 80);
  return stripped || `image_${Date.now()}`;
};

const sanitizeFolder = (folder = '/homexa') => {
  const clean = String(folder || '/homexa')
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/');
  if (!clean.startsWith('/homexa') || clean.includes('..')) {
    throw new Error('Invalid ImageKit upload folder.');
  }
  return clean;
};

export const uploadToImageKit = async (
  file,
  fileName,
  folder = '/homexa/properties',
  { tags = ['homexa', 'property'] } = {}
) => {
  const buffer = Buffer.isBuffer(file?.buffer) ? file.buffer : (Buffer.isBuffer(file) ? file : null);
  if (!buffer || buffer.length === 0) {
    throw new Error('Invalid image buffer for upload.');
  }

  // Defense-in-depth magic-byte validation even if called outside upload middleware
  const detected = detectImageType(buffer);
  if (!detected || !ALLOWED_IMAGE_MIME_TYPES.has(detected.mime)) {
    const err = new Error('Invalid image content. Only JPEG, PNG, WebP, and GIF images are allowed.');
    err.statusCode = 400;
    throw err;
  }

  const verifiedExt = MIME_TO_EXT[detected.mime];
  const safeFileName = `${sanitizeFileBaseName(fileName)}${verifiedExt}`;
  const safeFolder = sanitizeFolder(folder);
  const ik = getImageKit();

  try {
    const result = await ik.upload({
      file: buffer,
      fileName: safeFileName,
      folder: safeFolder,
      useUniqueFileName: true,
      tags: Array.isArray(tags) ? tags.filter(Boolean).slice(0, 10) : ['homexa']
    });
    return {
      url: result.url,
      fileId: result.fileId,
      thumbnailUrl: result.thumbnailUrl || result.url
    };
  } catch (error) {
    logger.error('ImageKit upload error', {
      folder: safeFolder,
      fileName: safeFileName,
      errMessage: error?.message
    });
    const uploadErr = new Error('Image upload failed');
    uploadErr.statusCode = 502;
    throw uploadErr;
  }
};

export const deleteFromImageKit = async (fileId) => {
  const cleanId = String(fileId || '').trim();
  if (!cleanId || cleanId.startsWith('mock_')) return false;

  try {
    const ik = getImageKit();
    await ik.deleteFile(cleanId);
    return true;
  } catch (error) {
    logger.warn('ImageKit orphan delete skipped', {
      fileId: cleanId,
      errMessage: error?.message
    });
    return false;
  }
};

export default getImageKit;
