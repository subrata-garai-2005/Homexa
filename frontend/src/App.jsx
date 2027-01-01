import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { LazyMotion, MotionConfig, domMax, m } from 'motion/react';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Home from './pages/Home';
import MobileBottomNav from './components/layout/MobileBottomNav';
import Toaster from './components/ui/Toaster';
import NetworkBanner from './components/ui/NetworkBanner';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { logout } from './store/slices/authSlice';
import {
  clearLegacyAuthStorage,
  clearAuthTokens,
  getAccessToken,
  sendLogoutBeacon
} from './api/axios';
import { useTheme } from './context/ThemeContext';
import { EASE_EDITORIAL } from './utils/motion';

const AskHomexa = lazy(() => import('./components/ai/AskHomexa'));
const CommandPalette = lazy(() => import('./components/ui/CommandPalette'));

const Properties = lazy(() => import('./pages/property/Properties'));
const PropertyDetails = lazy(() => import('./pages/property/PropertyDetails'));
const Login = lazy(() => import('./pages/auth/Login'));
const Signup = lazy(() => import('./pages/auth/Signup'));
const HostDashboard = lazy(() => import('./pages/host/HostDashboard'));
const PropertyForm = lazy(() => import('./pages/host/PropertyForm'));
const MyBookings = lazy(() => import('./pages/booking/MyBookings'));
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
          <Route path="/signup" element={<Signup />} />
          <Route path="/register" element={<Signup />} />
          <Route path="/map" element={<MapView />} />
          <Route path="/trip-planner" element={<Navigate to="/" replace />} />

          <Route path="/dashboard" element={<ProtectedRoute><UserDashboard /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/my-bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
          <Route path="/bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
          <Route path="/bookings/:id" element={<ProtectedRoute><BookingDetails /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />
          <Route path="/host" element={<ProtectedRoute allowedRoles={['admin']}><HostDashboard /></ProtectedRoute>} />
          <Route path="/host/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><HostDashboard /></ProtectedRoute>} />
          <Route path="/host/bookings" element={<Navigate to="/host/dashboard" replace />} />
          <Route path="/host/new" element={<ProtectedRoute allowedRoles={['admin']}><PropertyForm /></ProtectedRoute>} />
          <Route path="/host/edit/:id" element={<ProtectedRoute allowedRoles={['admin']}><PropertyForm /></ProtectedRoute>} />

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
    // Purge any legacy auth keys from localStorage/sessionStorage on load
    clearLegacyAuthStorage();

    // Avoid double-hitting backend during cold start on landing/catalog routes that already fetch /properties.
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
  }, []);

  // Log out on refresh, tab close, or navigating to another website (pagehide does NOT fire when switching tabs).
  // On pageshow with event.persisted === true (bfcache Back button), reload so a logged-in page is never restored.
  useEffect(() => {
    const handlePageHide = () => {
      const token = getAccessToken();
      if (token) {
        sendLogoutBeacon(token);
      }
      clearAuthTokens();
      dispatch(logout());
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        clearAuthTokens();
        dispatch(logout());
        window.location.reload();
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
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
