import crypto from 'crypto';
import RefreshToken from '../models/RefreshToken.js';
import { generateAccessToken, ACCESS_TOKEN_EXPIRE } from '../middleware/auth.js';
import { getClientIp } from '../middleware/rateLimiter.js';

export const REFRESH_COOKIE_NAME = 'homexa_refresh';

export const getRefreshTtlDays = () => {
  const days = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30);
  return Number.isFinite(days) && days > 0 ? days : 30;
};

export const hashRefreshToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');

export const getCookieOptions = (req) => {
  const isProd = process.env.NODE_ENV === 'production';
  const forwardedProto = req?.headers?.['x-forwarded-proto']?.split(',')[0]?.trim();
  const isHttps = isProd || forwardedProto === 'https' || req?.protocol === 'https';
  const maxAge = getRefreshTtlDays() * 24 * 60 * 60 * 1000;
  const sameSite = process.env.COOKIE_SAME_SITE || 'lax';

  return {
    httpOnly: true,
    secure: sameSite === 'none' ? true : isHttps,
    sameSite,
    path: '/api/auth',
    maxAge
  };
};

export const clearRefreshCookie = (req, res) => {
  const opts = getCookieOptions(req);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path
  });
};

export const formatPayoutDetails = (payoutDetails = {}) => ({
  method: payoutDetails?.method || '',
  accountHolderName: payoutDetails?.accountHolderName || '',
  bankName: payoutDetails?.bankName || '',
  accountNumberLast4: payoutDetails?.accountNumberLast4 || '',
  ifscCode: payoutDetails?.ifscCode || '',
  upiId: payoutDetails?.upiId || '',
  updatedAt: payoutDetails?.updatedAt || null
});

export const formatUserPayload = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  role: user.role === 'admin' ? 'admin' : 'guest',
  isHost: user.role === 'admin',
  isBlocked: Boolean(user.isBlocked),
  hostVerified: user.role === 'admin' ? true : Boolean(user.hostVerified),
  hostVerifiedAt: user.hostVerifiedAt || null,
  payoutDetails: formatPayoutDetails(user.payoutDetails),
  phone: user.phone,
  bio: user.bio,
  notificationPrefs: user.notificationPrefs || {
    emailBookings: true,
    securityAlerts: true,
    marketing: false
  },
  theme: user.theme === 'dark' || user.theme === 'light' ? user.theme : '',
  wishlist: user.wishlist,
  createdAt: user.createdAt
});

export const issueSession = async ({ user, req, res, familyId = crypto.randomUUID() }) => {
  const accessToken = generateAccessToken(user._id, user.tokenVersion);
  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashRefreshToken(rawRefresh);
  const expiresAt = new Date(Date.now() + getRefreshTtlDays() * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    familyId,
    expiresAt,
    createdByIp: getClientIp(req) || '',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250)
  });

  res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getCookieOptions(req));

  return {
    accessToken,
    tokenHash,
    familyId,
    expiresIn: ACCESS_TOKEN_EXPIRE()
  };
};
