import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { loginUser, clearError, clearSessionExpiredReason } from '../../store/slices/authSlice';
import { toast } from '../../utils/toast';
import { FiEye, FiEyeOff, FiArrowRight } from 'react-icons/fi';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';
  const { loading, error, isAuthenticated, sessionExpiredReason } = useSelector(s => s.auth);
  const expiredNotice = sessionExpiredReason || (location.state?.sessionExpired ? 'Your session expired after inactivity. Please sign in again.' : null);

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const result = await dispatch(loginUser({ email: email.trim(), password }));
    if (loginUser.fulfilled.match(result)) {
      dispatch(clearSessionExpiredReason());
      toast.success('Welcome back!');
      navigate(from, { replace: true });
    } else if (result.payload) {
      toast.error(result.payload);
    }
  };

  return (
    <div className="min-h-[80vh] flex bg-gray-50 dark:bg-[#0B0F19] text-gray-900 dark:text-gray-100 transition-colors">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-gray-900 dark:text-white">Welcome back</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">Log in to continue your journey</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {expiredNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-300">
                {expiredNotice}
              </div>
            )}
            {error && <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">{error}</div>}
            
            <div>
              <label htmlFor="login-email" className="text-sm font-medium mb-1.5 block text-gray-700 dark:text-gray-300">Email</label>
              <input id="login-email" name="email" type="email" autoComplete="email" spellCheck={false} required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="input-field" />
            </div>
            <div>
              <label htmlFor="login-password" className="text-sm font-medium mb-1.5 block text-gray-700 dark:text-gray-300">Password</label>
              <div className="relative">
                <input id="login-password" name="password" type={showPass ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" className="input-field pr-11" />
                <button type="button" aria-label={showPass ? 'Hide password' : 'Show password'} onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
                  {showPass ? <FiEyeOff /> : <FiEye />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="w-full btn-primary !py-3.5 !rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-sm">
              {loading ? 'Logging in…' : <>Log in <FiArrowRight /></>}
            </button>

            <div className="text-center text-sm text-gray-600 dark:text-gray-400">
              Don't have an account? <Link to="/register" className="font-semibold text-gray-900 dark:text-white underline hover:text-primary-600">Sign up</Link>
            </div>

          </form>
        </div>
      </div>
      <div className="hidden lg:flex flex-1 bg-gray-900 relative overflow-hidden">
        <img src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000" alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="relative z-10 flex flex-col justify-end p-12 text-white">
          <h2 className="font-display text-4xl font-bold leading-tight">Find homes that feel like yours</h2>
          <p className="mt-4 text-gray-300 max-w-md">Join thousands of travelers discovering unique stays with AI-powered recommendations.</p>
        </div>
      </div>
    </div>
  );
};

export default Login;
