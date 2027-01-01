import crypto from 'crypto';
import jwt from 'jsonwebtoken';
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
 * Persistent refresh-cookie sessions are disabled: tokens live only in browser memory.
 * Any legacy cookies are cleared and the caller must log in again.
 */
export const refreshSession = async (req, res) => {
  clearRefreshCookie(req, res);
  return res.status(401).json({
    success: false,
    code: 'REFRESH_DISABLED',
    message: 'Session ended. Please log in again.'
  });
};

const extractLogoutToken = (req) => {
  const authHeader = req?.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req?.body && typeof req.body === 'object' && typeof req.body.token === 'string') {
    return req.body.token.trim();
  }
  if (typeof req?.body === 'string' && req.body.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(req.body);
      if (typeof parsed?.token === 'string') return parsed.token.trim();
    } catch {
      return '';
    }
  }
  return '';
};

export const logout = async (req, res) => {
  try {
    const rawToken = extractLogoutToken(req);
    if (rawToken) {
      try {
        const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
        if (decoded?.id) {
          const tokenVer = Number(decoded.tv ?? 0);
          const versionMatch = tokenVer === 0
            ? { $or: [{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }] }
            : { tokenVersion: tokenVer };
          await User.updateOne(
            { _id: decoded.id, ...versionMatch },
            { $inc: { tokenVersion: 1 } }
          );
          await RefreshToken.updateMany(
            { user: decoded.id, revokedAt: null },
            { $set: { revokedAt: new Date(), revokedReason: 'logout' } }
          );
        }
      } catch {
        // Ignore invalid/expired logout tokens cleanly without affecting other users
      }
    }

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
    clearRefreshCookie(req, res);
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
