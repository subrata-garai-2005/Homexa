import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { loginUser, clearError, clearSessionExpiredReason } from '../../store/slices/authSlice';
import { toast } from '../../utils/toast';
import { LOCAL_MEDIA, handleImageFallback } from '../../utils/media';
import SeoHead from '../../components/seo/SeoHead';
import { FiEye, FiEyeOff, FiArrowRight } from 'react-icons/fi';

const getPostLoginPath = (user, fromPath) => {
  const role = user?.role === 'admin' ? 'admin' : (user?.role === 'host' || user?.isHost) ? 'host' : 'guest';
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'host') {
    if (fromPath && !fromPath.startsWith('/admin') && fromPath !== '/login' && fromPath !== '/signup' && fromPath !== '/register') {
      return fromPath;
    }
    return '/host/dashboard';
  }
  if (fromPath && !fromPath.startsWith('/admin') && !fromPath.startsWith('/host') && fromPath !== '/login' && fromPath !== '/signup' && fromPath !== '/register') {
    return fromPath;
  }
  return '/';
};

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;
  const { loading, error, isAuthenticated, user, sessionExpiredReason } = useSelector(s => s.auth);
  const expiredNotice = sessionExpiredReason || (location.state?.sessionExpired ? 'Your session expired after inactivity. Please sign in again.' : null);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getPostLoginPath(user, fromPath), { replace: true });
    }
  }, [isAuthenticated, user, navigate, fromPath]);

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const result = await dispatch(loginUser({ email: email.trim(), password }));
    if (loginUser.fulfilled.match(result)) {
      dispatch(clearSessionExpiredReason());
      toast.success('Signed in to Homexa');
      navigate(getPostLoginPath(result.payload?.user, fromPath), { replace: true });
    } else if (result.payload) {
      toast.error(result.payload);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex transition-colors">
      <SeoHead
        title="Sign In"
        description="Sign in to access your Homexa bookings, wishlist, and account."
        canonicalPath="/login"
        noindex
      />
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[420px] p-7 sm:p-8 rounded-2xl bg-white/80 dark:bg-[#1c1a18]/75 backdrop-blur-md border border-[#1f1b16]/10 dark:border-[#efe9de]/10 shadow-large">
          <div className="mb-8">
            <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Sign in</h1>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1.5 text-sm">Access your bookings, saved stays, and account</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {expiredNotice && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-300">
                {expiredNotice}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Email</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="input-field pr-11"
                />
                <button
                  type="button"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer"
                >
                  {showPass ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="w-full btn-primary !py-3 flex items-center justify-center gap-2 cursor-pointer">
              {loading ? 'Signing in…' : <>Sign in <FiArrowRight className="w-4 h-4" /></>}
            </button>

            <p className="text-center text-sm text-[#5e554a] dark:text-[#aaa398]">
              New to Homexa? <Link to="/signup" className="font-medium text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">Create an account</Link>
            </p>
          </form>
        </div>
      </div>

      <div className="hidden lg:flex flex-1 bg-[#161513] relative overflow-hidden">
        <img
          src={LOCAL_MEDIA.aboutJaipur}
          onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
          alt="Sunlit sandstone heritage courtyard in Jaipur"
          className="absolute inset-0 w-full h-full object-cover opacity-70 hero-drone-float"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141311]/90 via-[#141311]/35 to-transparent" />
        <div className="relative z-10 flex flex-col justify-end p-12 text-[#efe9de]">
          <h2 className="font-display text-3xl font-medium leading-tight max-w-md">
            Stay in verified villas, cottages, and heritage courtyards
          </h2>
          <p className="mt-3 text-sm text-[#d6cfc3] max-w-md leading-relaxed">
            Manage reservations, save favourite homes, and coordinate check-in details from your personal dashboard.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
