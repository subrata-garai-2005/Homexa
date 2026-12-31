import express from 'express';
import {
  register,
  login,
  refreshSession,
  logout,
  logoutAll,
  getMe,
  getProfile,
  updateProfile,
  uploadAvatar,
  changePassword,
  toggleWishlist,
  becomeHost,
  updatePayoutDetails,
  getWishlist
} from '../controllers/authController.js';
import { protect, authorizeHost } from '../middleware/auth.js';
import { avatarUpload, validateUploadedImages } from '../middleware/upload.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { authLimiter, passwordLimiter, refreshLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Strict brute-force rate limiter only on registration & login
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);

// Refresh token rotation & session revocation (uses HttpOnly cookie)
router.post('/refresh', refreshLimiter, refreshSession);
router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);

// Current authenticated user + Profile and Wishlist routes
router.get('/me', protect, getMe);
router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.post('/avatar', protect, avatarUpload.single('avatar'), validateUploadedImages, uploadAvatar);
router.put('/password', protect, passwordLimiter, changePassword);
router.post('/become-host', protect, becomeHost);
router.put('/payout-details', protect, authorizeHost, updatePayoutDetails);
router.get('/wishlist', protect, getWishlist);
router.post('/wishlist/:propertyId', protect, validateObjectId('propertyId'), toggleWishlist);

export default router;
