import { createContext, useContext, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  loginUser,
  registerUser,
  logoutUser,
  fetchProfile,
  clearError,
  clearSessionExpiredReason
} from '../store/slices/authSlice';

const AuthContext = createContext(null);

const getEffectiveRole = (user) => {
  if (!user) return null;
  if (user.role === 'admin') return 'admin';
  if (user.role === 'host' || user.isHost) return 'host';
  return 'guest';
};

export const AuthProvider = ({ children }) => {
  const dispatch = useDispatch();
  const { user, isAuthenticated, loading, sessionChecking, error, sessionExpiredReason } = useSelector(
    (state) => state.auth
  );

  const role = getEffectiveRole(user);
  const isAdmin = role === 'admin';
  const isHost = role === 'host' || isAdmin;
  const isGuest = role === 'guest';

  const login = useCallback((credentials) => dispatch(loginUser(credentials)), [dispatch]);
  const register = useCallback((payload) => dispatch(registerUser(payload)), [dispatch]);
  const logout = useCallback(() => dispatch(logoutUser()), [dispatch]);
  const refreshUser = useCallback(() => dispatch(fetchProfile()), [dispatch]);
  const resetError = useCallback(() => dispatch(clearError()), [dispatch]);
  const resetSessionExpired = useCallback(() => dispatch(clearSessionExpiredReason()), [dispatch]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated,
      loading,
      sessionChecking,
      error,
      sessionExpiredReason,
      role,
      isGuest,
      isHost,
      isAdmin,
      login,
      register,
      logout,
      refreshUser,
      resetError,
      resetSessionExpired
    }),
    [
      user,
      isAuthenticated,
      loading,
      sessionChecking,
      error,
      sessionExpiredReason,
      role,
      isGuest,
      isHost,
      isAdmin,
      login,
      register,
      logout,
      refreshUser,
      resetError,
      resetSessionExpired
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
