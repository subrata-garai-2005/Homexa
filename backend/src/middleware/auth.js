import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const ACCESS_TOKEN_EXPIRE = () => process.env.JWT_ACCESS_EXPIRE || '15m';

export const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'NO_TOKEN',
        message: 'Not authorized, no token'
      });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        return res.status(401).json({
          success: false,
          code: 'USER_NOT_FOUND',
          message: 'User not found'
        });
      }

      if (user.isBlocked) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_BLOCKED',
          message: 'Your account has been blocked by an administrator.'
        });
      }

      const tokenVer = Number(decoded.tv ?? 0);
      const currentVer = Number(user.tokenVersion ?? 0);
      if (!Number.isFinite(tokenVer) || tokenVer !== currentVer) {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_REVOKED',
          message: 'Session has been revoked. Please log in again.'
        });
      }

      req.user = user;
      next();
    } catch (err) {
      const isExpired = err?.name === 'TokenExpiredError';
      return res.status(401).json({
        success: false,
        code: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
        message: isExpired ? 'Access token expired' : 'Not authorized, token failed'
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Auth middleware error' });
  }
};

export const optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select('-password');
        const tokenVer = Number(decoded.tv ?? 0);
        const currentVer = Number(user?.tokenVersion ?? 0);
        if (user && !user.isBlocked && Number.isFinite(tokenVer) && tokenVer === currentVer) {
          req.user = user;
        }
      } catch {}
    }
    next();
  } catch {
    next();
  }
};

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        code: 'NO_TOKEN',
        message: 'Not authorized, please log in.'
      });
    }
    const effectiveRole = req.user.role === 'admin' ? 'admin' : 'guest';
    if (!roles.includes(effectiveRole)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: `Access denied. Required role: ${roles.join(' or ')}.`
      });
    }
    return next();
  };
};

// All listing/hosting operations are restricted to admin accounts.
export const authorizeHost = authorizeRoles('admin');

export const authorizeAdmin = authorizeRoles('admin');

export const generateAccessToken = (id, tokenVersion = 0) => {
  return jwt.sign({ id, tv: Number(tokenVersion || 0), type: 'access' }, process.env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRE()
  });
};

// Backward-compatible alias
export const generateToken = generateAccessToken;
