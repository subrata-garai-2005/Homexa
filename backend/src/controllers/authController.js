import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Property from '../models/Property.js';
import RefreshToken from '../models/RefreshToken.js';
import { sendWelcomeEmail } from '../utils/mailTemplates.js';
import { uploadToImageKit, deleteFromImageKit } from '../config/imagekit.js';
import { logger } from '../utils/logger.js';
import { sendAlert } from '../utils/monitor.js';
import { generateAccessToken } from '../middleware/auth.js';
import { getClientIp } from '../middleware/rateLimiter.js';
import {
  REFRESH_COOKIE_NAME,
  ACCESS_COOKIE_NAME,
  getAccessCookieOptions,
  hashRefreshToken,
  clearRefreshCookie,
  formatUserPayload,
  issueSession
} from '../services/authService.js';
import {
  validateRegisterPayload,
  validateLoginPayload,
  validateProfileUpdatePayload,
  validatePasswordChangePayload,
  validatePayoutDetailsPayload
} from '../validators/authValidator.js';

export { REFRESH_COOKIE_NAME, hashRefreshToken };

export const register = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body || {};

    const validation = validateRegisterPayload({ name, email, password, phone, role });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    const trimmedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: trimmedEmail });
    if (existing) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }

    const user = await User.create({
      name: name.trim(),
      email: trimmedEmail,
      password,
      phone: typeof phone === 'string' ? phone : '',
      role: 'guest',
      isHost: false,
      isBlocked: false
    });

    sendWelcomeEmail(user).catch(err => logger.warn('Welcome email failed', { errMessage: err.message }));

    const session = await issueSession({ user, req, res });

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token: session.accessToken,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      user: formatUserPayload(user)
    });
  } catch (error) {
    logger.error('Register error', { errMessage: error.message });
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }
    if (error.name === 'ValidationError') {
      const msg = Object.values(error.errors).map(e => e.message).join(', ');
      return res.status(400).json({ success: false, message: msg });
    }
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const validation = validateLoginPayload({ email, password });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        message: 'Your account has been blocked by an administrator.'
      });
    }

    const session = await issueSession({ user, req, res });

    res.json({
      success: true,
      message: 'Login successful',
      token: session.accessToken,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      user: formatUserPayload(user)
    });
  } catch (error) {
    logger.error('Login error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Login failed' });
  }
};

/**
 * Refresh access token using HttpOnly refresh cookie with strict token rotation & reuse detection.
 */
export const refreshSession = async (req, res) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      return res.status(401).json({
        success: false,
        code: 'REFRESH_TOKEN_MISSING',
        message: 'Session expired or missing. Please log in again.'
      });
    }

    const incomingHash = hashRefreshToken(rawRefresh);
    const currentIp = getClientIp(req) || '';
    const currentUa = String(req.headers?.['user-agent'] || '').slice(0, 250);

    // Atomically claim the unrevoked refresh token so concurrent tabs cannot race
    let storedToken = null;
    if (typeof RefreshToken.findOneAndUpdate === 'function') {
      storedToken = await RefreshToken.findOneAndUpdate(
        { tokenHash: incomingHash, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'rotating' } },
        { new: false }
      );
    } else {
      const candidate = await RefreshToken.findOne({ tokenHash: incomingHash });
      if (candidate && !candidate.revokedAt) {
        candidate.revokedAt = new Date();
        candidate.revokedReason = 'rotating';
        await candidate.save();
        storedToken = candidate;
      }
    }

    if (!storedToken) {
      const existing = await RefreshToken.findOne({ tokenHash: incomingHash });
      if (!existing) {
        clearRefreshCookie(req, res);
        return res.status(401).json({
          success: false,
          code: 'REFRESH_TOKEN_INVALID',
          message: 'Invalid session. Please log in again.'
        });
      }

      // Same-client short grace window prevents concurrent tabs / React StrictMode from triggering false reuse logout
      const revokedMs = existing.revokedAt ? Date.now() - new Date(existing.revokedAt).getTime() : Infinity;
      const isSameClient =
        (existing.createdByIp || '') === currentIp &&
        String(existing.userAgent || '').slice(0, 250) === currentUa;
      if (
        (existing.revokedReason === 'rotating' || existing.revokedReason === 'rotated') &&
        revokedMs >= 0 &&
        revokedMs <= 15000 &&
        isSameClient
      ) {
        return res.status(409).json({
          success: false,
          code: 'REFRESH_IN_PROGRESS',
          message: 'Session refresh already in progress. Please retry.'
        });
      }

      // Reuse Detection: if a rotated/revoked token is replayed by another client or after grace window, revoke the entire family
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'token_reuse_detected' } }
      );
      clearRefreshCookie(req, res);
      logger.warn('Refresh token reuse detected; family revoked', {
        userId: existing.user?.toString(),
        familyId: existing.familyId
      });
      sendAlert(
        `token_reuse_${existing.familyId}`,
        'Refresh token reuse detected — session family revoked',
        { userId: existing.user?.toString() },
        'critical'
      ).catch(() => {});

      return res.status(401).json({
        success: false,
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Security alert: session invalidated. Please log in again.'
      });
    }

    const rollbackClaim = async () => {
      if (typeof RefreshToken.updateOne === 'function') {
        await RefreshToken.updateOne(
          { tokenHash: incomingHash, revokedReason: 'rotating' },
          { $set: { revokedAt: null, revokedReason: null } }
        ).catch(() => {});
      }
    };

    if (storedToken.expiresAt <= new Date()) {
      await RefreshToken.updateOne(
        { tokenHash: incomingHash },
        { $set: { revokedAt: new Date(), revokedReason: 'expired' } }
      );
      clearRefreshCookie(req, res);
      return res.status(401).json({
        success: false,
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Your session has expired. Please log in again.'
      });
    }

    const user = await User.findById(storedToken.user);
    if (!user) {
      await RefreshToken.updateOne(
        { tokenHash: incomingHash },
        { $set: { revokedAt: new Date(), revokedReason: 'user_not_found' } }
      );
      clearRefreshCookie(req, res);
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Account no longer exists. Please register or log in.'
      });
    }

    if (user.isBlocked) {
      await RefreshToken.updateOne(
        { tokenHash: incomingHash },
        { $set: { revokedAt: new Date(), revokedReason: 'user_blocked' } }
      );
      clearRefreshCookie(req, res);
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_BLOCKED',
        message: 'Your account has been blocked by an administrator.'
      });
    }

    // Rotate refresh token within the same family
    let nextSession;
    try {
      nextSession = await issueSession({ user, req, res, familyId: storedToken.familyId });
    } catch (issueErr) {
      await rollbackClaim();
      throw issueErr;
    }

    await RefreshToken.updateOne(
      { tokenHash: incomingHash },
      { $set: { revokedReason: 'rotated', replacedByHash: nextSession.tokenHash } }
    );

    return res.json({
      success: true,
      token: nextSession.accessToken,
      accessToken: nextSession.accessToken,
      expiresIn: nextSession.expiresIn,
      user: formatUserPayload(user)
    });
  } catch (error) {
    logger.error('Refresh session error', { errMessage: error.message });
    return res.status(500).json({ success: false, message: 'Failed to refresh session' });
  }
};

export const logout = async (req, res) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh) {
      const tokenHash = hashRefreshToken(rawRefresh);
      await RefreshToken.updateOne(
        { tokenHash, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } }
      );
    }
    clearRefreshCookie(req, res);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    clearRefreshCookie(req, res);
    logger.error('Logout error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Logout failed' });
  }
};

export const logoutAll = async (req, res) => {
  try {
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    await RefreshToken.updateMany(
      { user: req.user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'logout_all' } }
    );
    clearRefreshCookie(req, res);
    res.json({ success: true, message: 'All active sessions revoked' });
  } catch (error) {
    logger.error('Logout all error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to revoke all sessions' });
  }
};

const PUBLIC_APPROVED_PROPERTY_MATCH = {
  isAvailable: true,
  $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
};

export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate({ path: 'wishlist', match: PUBLIC_APPROVED_PROPERTY_MATCH });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (Array.isArray(user.wishlist)) {
      user.wishlist = user.wishlist.filter(Boolean);
    }
    res.json({ success: true, user: formatUserPayload(user) });
  } catch (error) {
    logger.error('Get profile error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to fetch profile' });
  }
};

export const getMe = getProfile;

export const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+avatarFileId');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const validation = validateProfileUpdatePayload(req.body || {}, user.notificationPrefs);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors
      });
    }

    const { updates } = validation;
    if (Object.keys(updates).length === 0) {
      return res.json({
        success: true,
        message: 'No changes to update',
        user: formatUserPayload(user)
      });
    }

    let oldAvatarFileId = '';
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.phone !== undefined) user.phone = updates.phone;
    if (updates.bio !== undefined) user.bio = updates.bio;
    if (updates.avatar !== undefined && updates.avatar !== user.avatar) {
      oldAvatarFileId = user.avatarFileId || '';
      user.avatar = updates.avatar;
      user.avatarFileId = '';
    }
    if (updates.notificationPrefs !== undefined) user.notificationPrefs = updates.notificationPrefs;
    if (updates.theme !== undefined) user.theme = updates.theme;

    await user.save();
    if (oldAvatarFileId) {
      await deleteFromImageKit(oldAvatarFileId);
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: formatUserPayload(user)
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const msg = Object.values(error.errors).map(e => e.message).join(', ');
      return res.status(400).json({ success: false, message: msg });
    }
    logger.error('Profile update error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Profile update failed' });
  }
};

export const uploadAvatar = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please select an image file to upload.' });
  }

  let uploaded = null;
  try {
    const user = await User.findById(req.user._id).select('+avatarFileId');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const oldAvatarFileId = user.avatarFileId || '';
    uploaded = await uploadToImageKit(
      req.file,
      `avatar_${user._id}_${Date.now()}`,
      '/homexa/avatars',
      { tags: ['homexa', 'avatar'] }
    );

    user.avatar = uploaded.url;
    user.avatarFileId = uploaded.fileId || '';
    await user.save();

    if (oldAvatarFileId && oldAvatarFileId !== user.avatarFileId) {
      await deleteFromImageKit(oldAvatarFileId);
    }

    return res.json({
      success: true,
      message: 'Avatar uploaded successfully',
      avatar: user.avatar,
      user: formatUserPayload(user)
    });
  } catch (error) {
    if (uploaded?.fileId) {
      await deleteFromImageKit(uploaded.fileId);
    }
    logger.error('Avatar upload error', { errMessage: error.message });
    const statusCode = error.statusCode || 500;
    const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Avatar upload failed'
      : (error.message || 'Avatar upload failed');
    return res.status(statusCode).json({ success: false, message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    const validation = validatePasswordChangePayload({ currentPassword, newPassword, confirmPassword });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    await user.save();

    // Revoke other active refresh sessions while keeping the current cookie session if present
    const currentRawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    const currentHash = currentRawRefresh ? hashRefreshToken(currentRawRefresh) : null;
    await RefreshToken.updateMany(
      {
        user: user._id,
        revokedAt: null,
        ...(currentHash ? { tokenHash: { $ne: currentHash } } : {})
      },
      { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } }
    );

    const accessToken = generateAccessToken(user._id, user.tokenVersion);
    if (typeof res.cookie === 'function') {
      res.cookie(ACCESS_COOKIE_NAME, accessToken, getAccessCookieOptions(req));
    }
    res.json({
      success: true,
      message: 'Password updated successfully',
      accessToken,
      token: accessToken
    });
  } catch (error) {
    logger.error('Password change error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update password' });
  }
};

export const toggleWishlist = async (req, res) => {
  try {
    const { propertyId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    const propertyExists = await Property.findById(propertyId);
    if (!propertyExists) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const index = user.wishlist.findIndex(id => id.toString() === propertyId);
    if (index > -1) {
      user.wishlist.splice(index, 1);
    } else {
      const isApproved = !propertyExists.approvalStatus || propertyExists.approvalStatus === 'approved';
      if (!isApproved || propertyExists.isAvailable === false) {
        return res.status(404).json({ success: false, message: 'Property not found' });
      }
      user.wishlist.push(propertyId);
    }
    await user.save();
    await user.populate({ path: 'wishlist', match: PUBLIC_APPROVED_PROPERTY_MATCH });

    res.json({ success: true, wishlist: (user.wishlist || []).filter(Boolean) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Wishlist update failed' });
  }
};

export const becomeHost = async (req, res) => {
  return res.status(403).json({
    success: false,
    code: 'HOST_SIGNUP_DISABLED',
    message: 'Self-service host accounts are disabled. Properties are managed by Homexa Admin only.'
  });
};

export const updatePayoutDetails = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+payoutDetails.accountNumber');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const validation = validatePayoutDetailsPayload(req.body || {}, user.payoutDetails || {});
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    user.payoutDetails = validation.payoutDetails;
    await user.save();

    res.json({
      success: true,
      message: 'Payout details updated successfully',
      user: formatUserPayload(user)
    });
  } catch (error) {
    logger.error('Update payout details error', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update payout details' });
  }
};

export const getWishlist = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate({
      path: 'wishlist',
      match: PUBLIC_APPROVED_PROPERTY_MATCH,
      populate: { path: 'host', select: 'name avatar' }
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, wishlist: (user.wishlist || []).filter(Boolean) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch wishlist' });
  }
};
