import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { registerUser, clearError } from '../../store/slices/authSlice';
import { toast } from '../../utils/toast';
import { sanitizePhoneInput, validatePhone } from '../../utils/profileValidation';
import { LOCAL_MEDIA, handleImageFallback } from '../../utils/media';
import SeoHead from '../../components/seo/SeoHead';
import { FiEye, FiEyeOff, FiArrowRight } from 'react-icons/fi';

const Register = () => {
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [showPass, setShowPass] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated, user } = useSelector(s => s.auth);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(user.role === 'admin' ? '/admin/dashboard' : '/', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);
  useEffect(() => { dispatch(clearError()); }, [dispatch]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedPhone = form.phone;
    if (cleanedPhone) {
      const phoneError = validatePhone(cleanedPhone, { required: false });
      if (phoneError) {
        toast.error(phoneError);
        return;
      }
    }
    const result = await dispatch(registerUser({
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      phone: cleanedPhone
    }));
    if (registerUser.fulfilled.match(result)) {
      toast.success('Account created');
      navigate('/', { replace: true });
    } else if (result.payload) {
      toast.error(result.payload);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex transition-colors">
      <SeoHead
        title="Sign Up"
        description="Create a Homexa account to book verified stays across India."
        canonicalPath="/signup"
        noindex
      />
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[420px] p-7 sm:p-8 rounded-2xl bg-white/80 dark:bg-[#1c1a18]/75 backdrop-blur-md border border-[#1f1b16]/10 dark:border-[#efe9de]/10 shadow-large">
          <div className="mb-6">
            <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Create account</h1>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1.5 text-sm">Create your guest account to book verified stays across India</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="register-name" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Full name</label>
              <input id="register-name" name="name" autoComplete="name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Aarav Sharma" className="input-field" />
            </div>
            <div>
              <label htmlFor="register-email" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Email</label>
              <input id="register-email" name="email" type="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className="input-field" />
            </div>
            <div>
              <label htmlFor="register-phone" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Phone (optional, 10 digits)</label>
              <input
                id="register-phone"
                name="phone"
                type="tel"
                autoComplete="tel-national"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={e => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                placeholder="9145632198"
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="register-password" className="text-sm font-medium mb-1.5 block text-[#1f1b16] dark:text-[#efe9de]">Password</label>
              <div className="relative">
                <input id="register-password" name="password" type={showPass ? 'text' : 'password'} autoComplete="new-password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" className="input-field pr-11" />
                <button type="button" aria-label={showPass ? 'Hide password' : 'Show password'} onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer">
                  {showPass ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="w-full btn-primary !py-3 flex items-center justify-center gap-2 cursor-pointer">
              {loading ? 'Creating…' : <>Create account <FiArrowRight className="w-4 h-4" /></>}
            </button>
            <p className="text-center text-xs text-[#7b7266] dark:text-[#8a847a] leading-relaxed">
              By creating an account, you agree to our{' '}
              <Link to="/terms" className="underline hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Terms</Link>,{' '}
              <Link to="/privacy-policy" className="underline hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Privacy Policy</Link>, and{' '}
              <Link to="/refund-policy" className="underline hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Refund Policy</Link>.
            </p>
            <p className="text-center text-sm text-[#5e554a] dark:text-[#aaa398]">
              Already have an account? <Link to="/login" className="font-medium text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">Sign in</Link>
            </p>
          </form>
        </div>
      </div>

      <div className="hidden lg:flex flex-1 bg-[#161513] relative overflow-hidden">
        <img
          src={LOCAL_MEDIA.servicesManali}
          onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
          alt="Cedar chalet living room overlooking misty pine hills in Manali"
          className="absolute inset-0 w-full h-full object-cover opacity-70 hero-drone-float"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141311]/90 via-[#141311]/35 to-transparent" />
        <div className="relative z-10 flex flex-col justify-end p-12 text-[#efe9de]">
          <h2 className="font-display text-3xl font-medium leading-tight max-w-md">
            Book verified stays across India
          </h2>
          <p className="mt-3 text-sm text-[#d6cfc3] max-w-md leading-relaxed">
            Save favorite villas, plan itineraries, and book directly with secure Razorpay checkout.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;
