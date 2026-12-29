import { Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import SeoHead from '../seo/SeoHead';
import NotFound from '../../pages/NotFound';
import { FiLock } from 'react-icons/fi';

const RouteLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

const ProtectedRoute = ({ allowedRoles, children }) => {
  const { isAuthenticated, sessionChecking, sessionExpiredReason, role, isAdmin } = useAuth();
  const location = useLocation();
  const isAdminOnly = Array.isArray(allowedRoles) && allowedRoles.length === 1 && allowedRoles[0] === 'admin';

  if (sessionChecking) return <RouteLoader />;

  // Hide admin routes completely from logged-out users, guests, and hosts
  if (isAdminOnly && (!isAuthenticated || !isAdmin)) {
    return <NotFound />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: location, sessionExpired: Boolean(sessionExpiredReason) }}
        replace
      />
    );
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <SeoHead title="Access Denied" canonicalPath={location.pathname} noindex />
        <div className="max-w-md w-full p-8 text-center space-y-4 rounded-2xl bg-white/80 dark:bg-[#1c1a18]/80 backdrop-blur-md border border-[#1f1b16]/10 dark:border-[#efe9de]/10 shadow-large">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
            <FiLock className="w-6 h-6" />
          </div>
          <p className="text-xs font-medium tracking-wider uppercase text-red-500">403 Forbidden</p>
          <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            Access denied
          </h1>
          <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">
            Your current account role (<strong>{role}</strong>) does not have permission to view this page.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/my-bookings" className="btn-primary text-sm">My bookings</Link>
            <Link to="/" className="btn-secondary text-sm">Explore stays</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <SeoHead title="Account & Dashboard" canonicalPath={location.pathname} noindex />
      {children}
    </>
  );
};

export default ProtectedRoute;
