import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LazyMotion, MotionConfig, domMax, m } from 'motion/react';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Home from './pages/Home';
import MobileBottomNav from './components/layout/MobileBottomNav';
import Toaster from './components/ui/Toaster';
import NetworkBanner from './components/ui/NetworkBanner';
import SeoHead from './components/seo/SeoHead';
import { restoreSession, becomeHost } from './store/slices/authSlice';
import { toast } from './utils/toast';
import { useTheme } from './context/ThemeContext';
import { EASE_EDITORIAL } from './utils/motion';

const AskHomexa = lazy(() => import('./components/ai/AskHomexa'));
const CommandPalette = lazy(() => import('./components/ui/CommandPalette'));

const Properties = lazy(() => import('./pages/property/Properties'));
const PropertyDetails = lazy(() => import('./pages/property/PropertyDetails'));
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const HostDashboard = lazy(() => import('./pages/host/HostDashboard'));
const PropertyForm = lazy(() => import('./pages/host/PropertyForm'));
const Bookings = lazy(() => import('./pages/booking/Bookings'));
const BookingDetails = lazy(() => import('./pages/booking/BookingDetails'));
const MapView = lazy(() => import('./pages/property/MapView'));
const Profile = lazy(() => import('./pages/user/Profile'));
const UserDashboard = lazy(() => import('./pages/user/UserDashboard'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const About = lazy(() => import('./pages/About'));
const Services = lazy(() => import('./pages/Services'));
const Contact = lazy(() => import('./pages/Contact'));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy'));
const TermsConditions = lazy(() => import('./pages/legal/TermsConditions'));
const RefundPolicy = lazy(() => import('./pages/legal/RefundPolicy'));
const Wishlist = lazy(() => import('./pages/user/Wishlist'));
const NotFound = lazy(() => import('./pages/NotFound'));

const RouteFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, sessionChecking, sessionExpiredReason } = useSelector(s => s.auth);
  const location = useLocation();
  if (sessionChecking) return <RouteFallback />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: location, sessionExpired: Boolean(sessionExpiredReason) }}
        replace
      />
    );
  }
  return (
    <>
      <SeoHead title="Account & Dashboard" canonicalPath={location.pathname} noindex />
      {children}
    </>
  );
};

const BecomeHostGate = () => {
  const dispatch = useDispatch();
  const [upgrading, setUpgrading] = useState(false);

  const handleUpgrade = async () => {
    setUpgrading(true);
    const result = await dispatch(becomeHost());
    if (becomeHost.fulfilled.match(result)) {
      toast.success('Host account enabled! You can now manage listings and payouts.');
    } else {
      toast.error(typeof result.payload === 'string' ? result.payload : 'Failed to enable host mode');
    }
    setUpgrading(false);
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="card p-8 max-w-md text-center space-y-4">
        <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Host access required</h1>
        <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">
          Your account is currently a <strong>Guest</strong>. Switch to a Host account to publish listings, manage incoming bookings, and configure payouts.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleUpgrade}
            disabled={upgrading}
            className="btn-primary text-sm cursor-pointer disabled:opacity-50"
          >
            {upgrading ? 'Enabling host mode…' : 'Become a Host'}
          </button>
          <Link to="/host/new" className="btn-secondary text-sm">List first property</Link>
        </div>
      </div>
    </div>
  );
};

const RoleRoute = ({ allowedRoles, children }) => {
  const { user, isAuthenticated, sessionChecking, sessionExpiredReason } = useSelector(s => s.auth);
  const location = useLocation();
  if (sessionChecking) return <RouteFallback />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: location, sessionExpired: Boolean(sessionExpiredReason) }}
        replace
      />
    );
  }
  const effectiveRole = user?.role === 'admin' ? 'admin' : (user?.isHost || user?.role === 'host') ? 'host' : 'guest';
  const hasAccess = allowedRoles.includes(effectiveRole);

  if (!hasAccess) {
    if (allowedRoles.includes('host') && !allowedRoles.includes('guest')) {
      return (
        <>
          <SeoHead title="Host Access Required" canonicalPath={location.pathname} noindex />
          <BecomeHostGate />
        </>
      );
    }
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <SeoHead title="Access Restricted" canonicalPath={location.pathname} noindex />
        <div className="card p-8 max-w-md text-center space-y-4">
          <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Admin access required</h1>
          <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">
            This section is restricted to platform administrators.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/dashboard" className="btn-primary text-sm">Go to dashboard</Link>
            <Link to="/" className="btn-secondary text-sm">Home</Link>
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

// Animated page wrapper: re-mounts on route change for a soft fade/slide, and scrolls to top
const AnimatedRoutes = () => {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <m.main
      id="main-content"
      tabIndex={-1}
      key={location.pathname}
      initial={{ opacity: 0.92, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
      className="flex-1 focus:outline-none"
    >
      <Suspense fallback={<RouteFallback />}>
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/services" element={<Services />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
          <Route path="/terms" element={<TermsConditions />} />
          <Route path="/terms-and-conditions" element={<Navigate to="/terms" replace />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/cancellation-policy" element={<Navigate to="/refund-policy" replace />} />
          <Route path="/properties" element={<Properties />} />
          <Route path="/properties/:id" element={<PropertyDetails />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/map" element={<MapView />} />
          <Route path="/trip-planner" element={<Navigate to="/" replace />} />

          <Route path="/dashboard" element={<ProtectedRoute><UserDashboard /></ProtectedRoute>} />
          <Route path="/admin" element={<RoleRoute allowedRoles={['admin']}><AdminDashboard /></RoleRoute>} />
          <Route path="/bookings" element={<ProtectedRoute><Bookings /></ProtectedRoute>} />
          <Route path="/bookings/:id" element={<ProtectedRoute><BookingDetails /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />
          <Route path="/host" element={<RoleRoute allowedRoles={['host', 'admin']}><HostDashboard /></RoleRoute>} />
          <Route path="/host/bookings" element={<Navigate to="/host" replace />} />
          <Route path="/host/new" element={<ProtectedRoute><PropertyForm /></ProtectedRoute>} />
          <Route path="/host/edit/:id" element={<RoleRoute allowedRoles={['host', 'admin']}><PropertyForm /></RoleRoute>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </m.main>
  );
};

function App() {
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector(s => s.auth);
  const { setTheme } = useTheme();
  const lastSyncedThemeUserRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      lastSyncedThemeUserRef.current = null;
      return;
    }
    const syncKey = `${user._id}:${user.theme || ''}`;
    if (lastSyncedThemeUserRef.current === syncKey) return;
    if (user.theme === 'dark' || user.theme === 'light') {
      setTheme(user.theme);
    }
    lastSyncedThemeUserRef.current = syncKey;
  }, [isAuthenticated, user?._id, user?.theme, setTheme]);

  useEffect(() => {
    dispatch(restoreSession());
    // Avoid double-hitting Render during cold start on landing/catalog routes that already fetch /properties.
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const skipWarmup = path === '/' || path.startsWith('/properties');
    const alreadyWarmed = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('homexa_warmed') === '1';
    if (import.meta.env.PROD && !skipWarmup && !alreadyWarmed) {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('homexa_warmed', '1');
      }
      const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
      fetch(`${base}/health`).catch(() => {});
    }
  }, [dispatch]);

  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <Router>
          <div className="min-h-screen flex flex-col pb-16 md:pb-0">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-full focus:bg-stone-900 focus:text-white focus:text-sm focus:font-semibold focus:shadow-large"
            >
              Skip to main content
            </a>
            <NetworkBanner />
            <Navbar />
            <AnimatedRoutes />
            <Footer />
            <Suspense fallback={null}>
              <AskHomexa />
              <CommandPalette />
            </Suspense>
            <MobileBottomNav />
            <Toaster />
          </div>
        </Router>
      </MotionConfig>
    </LazyMotion>
  );
}

export default App;
