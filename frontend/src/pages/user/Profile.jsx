import { useState, useEffect, useCallback, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import {
  fetchProfile,
  updateProfile,
  uploadAvatar,
  changePassword,
  becomeHost,
  logout
} from '../../store/slices/authSlice';
import { useTheme } from '../../context/ThemeContext';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import {
  ALLOWED_IMAGE_ACCEPT,
  validateImageFile
} from '../../utils/media';
import Avatar from '../../components/ui/Avatar';
import { EASE_EDITORIAL, SPRING_PILL } from '../../utils/motion';
import {
  BIO_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  sanitizePhoneInput,
  validateName,
  validateEmail,
  validatePhone,
  validateAvatarUrl,
  validateBio,
  validateProfileForm,
  validatePasswordForm
} from '../../utils/profileValidation';
import {
  FiUser,
  FiLock,
  FiSliders,
  FiSave,
  FiAward,
  FiCheck,
  FiEdit2,
  FiEye,
  FiEyeOff,
  FiAlertCircle,
  FiCheckCircle,
  FiSun,
  FiMoon,
  FiX,
  FiRefreshCw,
  FiLoader,
  FiUpload
} from 'react-icons/fi';

const TABS = [
  { id: 'profile', label: 'Personal details', icon: FiUser },
  { id: 'security', label: 'Password & security', icon: FiLock },
  { id: 'preferences', label: 'Preferences', icon: FiSliders }
];

const getMemberSince = (createdAt) => {
  if (!createdAt) return '';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};

const getRoleLabel = (user) => {
  if (user?.role === 'admin') return 'Admin';
  if (user?.isHost || user?.role === 'host') return 'Host';
  return 'Guest';
};

const extractErrorPayload = (payload, fallbackMessage) => {
  if (payload && typeof payload === 'object') {
    return {
      message: payload.message || fallbackMessage,
      errors: payload.errors && typeof payload.errors === 'object' ? payload.errors : {}
    };
  }
  return {
    message: typeof payload === 'string' && payload ? payload : fallbackMessage,
    errors: {}
  };
};

const Profile = () => {
  const { user } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { theme: activeTheme, setTheme } = useTheme();
  const tabRefs = useRef([]);

  const [activeTab, setActiveTab] = useState('profile');
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState('');

  // Personal details state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    avatar: user?.avatar || ''
  });
  const [formErrors, setFormErrors] = useState({});
  const [phoneNotice, setPhoneNotice] = useState('');
  const [profileStatus, setProfileStatus] = useState(null); // { type: 'success' | 'error', message }
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('');
  const avatarInputRef = useRef(null);

  // Host upgrade state
  const [upgrading, setUpgrading] = useState(false);
  const [showBecomeHostConfirm, setShowBecomeHostConfirm] = useState(false);

  // Password & security state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [pwErrors, setPwErrors] = useState({});
  const [pwStatus, setPwStatus] = useState(null); // { type: 'success' | 'error', message }
  const [showPwFields, setShowPwFields] = useState({
    current: false,
    next: false,
    confirm: false
  });
  const [savingPw, setSavingPw] = useState(false);
  const [showRevokeConfirm, setShowRevokeConfirm] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  // Preferences state
  const [prefs, setPrefs] = useState({
    emailBookings: user?.notificationPrefs?.emailBookings ?? true,
    securityAlerts: user?.notificationPrefs?.securityAlerts ?? true,
    marketing: user?.notificationPrefs?.marketing ?? false
  });
  const [selectedTheme, setSelectedTheme] = useState(
    user?.theme === 'dark' || user?.theme === 'light' ? user.theme : activeTheme
  );
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsStatus, setPrefsStatus] = useState(null); // { type: 'success' | 'error', message }

  const [prevUser, setPrevUser] = useState(user);

  const resetFormFromUser = useCallback((sourceUser) => {
    setForm({
      name: sourceUser?.name || '',
      phone: sourceUser?.phone || '',
      bio: sourceUser?.bio || '',
      avatar: sourceUser?.avatar || ''
    });
    setFormErrors({});
    setPhoneNotice('');
  }, []);

  if (user !== prevUser) {
    setPrevUser(user);
    if (!editing) {
      setForm({
        name: user?.name || '',
        phone: user?.phone || '',
        bio: user?.bio || '',
        avatar: user?.avatar || ''
      });
    }
    if (user?.notificationPrefs) {
      setPrefs({
        emailBookings: user.notificationPrefs.emailBookings ?? true,
        securityAlerts: user.notificationPrefs.securityAlerts ?? true,
        marketing: user.notificationPrefs.marketing ?? false
      });
    }
    if (user?.theme === 'dark' || user?.theme === 'light') {
      setSelectedTheme(user.theme);
    }
  }

  const loadLatestProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileLoadError('');
    const result = await dispatch(fetchProfile());
    if (fetchProfile.rejected.match(result)) {
      setProfileLoadError(
        typeof result.payload === 'string' && result.payload
          ? result.payload
          : 'Could not load your latest account details. Please try again.'
      );
    }
    setProfileLoading(false);
  }, [dispatch]);

  useEffect(() => {
    let cancelled = false;
    dispatch(fetchProfile()).then((result) => {
      if (cancelled) return;
      if (fetchProfile.rejected.match(result)) {
        setProfileLoadError(
          typeof result.payload === 'string' && result.payload
            ? result.payload
            : 'Could not load your latest account details. Please try again.'
        );
      } else {
        setProfileLoadError('');
      }
      setProfileLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const handleStartEdit = () => {
    setActiveTab('profile');
    resetFormFromUser(user);
    setProfileStatus(null);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    resetFormFromUser(user);
    setProfileStatus(null);
    setEditing(false);
  };

  const handleNameChange = (value) => {
    setForm((prev) => ({ ...prev, name: value }));
    setProfileStatus(null);
    if (formErrors.name) {
      const err = validateName(value);
      setFormErrors((prev) => ({ ...prev, name: err || undefined }));
    }
  };

  const handlePhoneChange = (rawValue) => {
    const hasInvalidChars = /\D/.test(rawValue);
    const exceedsMax = rawValue.length > 10;
    const cleaned = sanitizePhoneInput(rawValue);

    setForm((prev) => ({ ...prev, phone: cleaned }));
    setProfileStatus(null);

    if (hasInvalidChars) {
      setPhoneNotice('Only digits 0-9 are allowed. Letters, spaces, and +91 were removed.');
    } else if (exceedsMax) {
      setPhoneNotice('Maximum length is 10 digits.');
    } else {
      setPhoneNotice('');
    }

    if (cleaned.length === 10 || formErrors.phone) {
      const err = validatePhone(cleaned, { required: true });
      setFormErrors((prev) => ({ ...prev, phone: err || undefined }));
    }
  };

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  const handleAvatarChange = (value) => {
    setForm((prev) => ({ ...prev, avatar: value }));
    setProfileStatus(null);
    if (formErrors.avatar) {
      const err = validateAvatarUrl(value);
      setFormErrors((prev) => ({ ...prev, avatar: err || undefined }));
    }
  };

  const handleAvatarFileSelect = async (e) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file || uploadingAvatar) return;

    const check = validateImageFile(file);
    if (!check.valid) {
      setFormErrors((prev) => ({ ...prev, avatar: check.reason }));
      setProfileStatus({ type: 'error', message: check.reason });
      toast.warning(check.reason);
      return;
    }

    const preview = URL.createObjectURL(file);
    setAvatarPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return preview;
    });
    setFormErrors((prev) => ({ ...prev, avatar: undefined }));
    setProfileStatus(null);
    setUploadingAvatar(true);

    try {
      const result = await dispatch(uploadAvatar(file));
      if (uploadAvatar.fulfilled.match(result)) {
        const updatedUser = result.payload;
        setForm((prev) => ({ ...prev, avatar: updatedUser?.avatar || '' }));
        setProfileStatus({ type: 'success', message: 'Avatar uploaded to ImageKit.' });
        toast.success('Avatar uploaded');
      } else {
        const message = typeof result.payload === 'string' && result.payload
          ? result.payload
          : 'Avatar upload failed.';
        setFormErrors((prev) => ({ ...prev, avatar: message }));
        setProfileStatus({ type: 'error', message });
        toast.error(message);
      }
    } finally {
      setUploadingAvatar(false);
      setAvatarPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    }
  };

  const handleBioChange = (value) => {
    setForm((prev) => ({ ...prev, bio: value }));
    setProfileStatus(null);
    if (formErrors.bio) {
      const err = validateBio(value);
      setFormErrors((prev) => ({ ...prev, bio: err || undefined }));
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    if (saving) return;

    const payload = {
      name: form.name.trim(),
      phone: form.phone,
      bio: form.bio.trim(),
      avatar: form.avatar.trim()
    };

    const validationErrors = validateProfileForm(payload);
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      const firstError = Object.values(validationErrors)[0];
      setProfileStatus({ type: 'error', message: firstError });
      toast.warning(firstError);
      return;
    }

    setFormErrors({});
    setPhoneNotice('');
    setProfileStatus(null);
    setSaving(true);

    try {
      const result = await dispatch(updateProfile(payload));
      if (updateProfile.fulfilled.match(result)) {
        const updatedUser = result.payload;
        resetFormFromUser(updatedUser);
        setEditing(false);
        setProfileStatus({ type: 'success', message: 'Your profile changes have been saved.' });
        toast.success('Profile updated');
      } else {
        const { message, errors } = extractErrorPayload(result.payload, 'Failed to update profile.');
        if (Object.keys(errors).length > 0) setFormErrors(errors);
        setProfileStatus({ type: 'error', message });
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (savingPw) return;

    const validationErrors = validatePasswordForm(pwForm);
    if (Object.keys(validationErrors).length > 0) {
      setPwErrors(validationErrors);
      const firstError = Object.values(validationErrors)[0];
      setPwStatus({ type: 'error', message: firstError });
      toast.warning(firstError);
      return;
    }

    setPwErrors({});
    setPwStatus(null);
    setSavingPw(true);

    try {
      const result = await dispatch(changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmPassword: pwForm.confirmPassword
      }));
      if (changePassword.fulfilled.match(result)) {
        setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setShowPwFields({ current: false, next: false, confirm: false });
        setPwStatus({
          type: 'success',
          message: 'Password updated successfully. Other active sessions have been signed out.'
        });
        toast.success('Password updated');
      } else {
        const message = typeof result.payload === 'string' && result.payload
          ? result.payload
          : 'Could not update password. Please verify your current password.';
        setPwStatus({ type: 'error', message });
        toast.error(message);
      }
    } finally {
      setSavingPw(false);
    }
  };

  const handleThemeSelect = (nextTheme) => {
    setSelectedTheme(nextTheme);
    setTheme(nextTheme);
    setPrefsStatus(null);
  };

  const handleResetPrefs = () => {
    const savedPrefs = {
      emailBookings: user?.notificationPrefs?.emailBookings ?? true,
      securityAlerts: user?.notificationPrefs?.securityAlerts ?? true,
      marketing: user?.notificationPrefs?.marketing ?? false
    };
    const savedTheme = user?.theme === 'dark' || user?.theme === 'light' ? user.theme : activeTheme;
    setPrefs(savedPrefs);
    setSelectedTheme(savedTheme);
    setTheme(savedTheme);
    setPrefsStatus(null);
  };

  const handleSavePrefs = async () => {
    if (savingPrefs) return;
    setPrefsStatus(null);
    setSavingPrefs(true);

    try {
      const result = await dispatch(updateProfile({
        notificationPrefs: prefs,
        theme: selectedTheme
      }));
      if (updateProfile.fulfilled.match(result)) {
        setTheme(selectedTheme);
        setPrefsStatus({ type: 'success', message: 'Your preferences have been saved.' });
        toast.success('Preferences saved');
      } else {
        const { message } = extractErrorPayload(result.payload, 'Failed to save preferences.');
        setPrefsStatus({ type: 'error', message });
        toast.error(message);
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!showRevokeConfirm) {
      setShowRevokeConfirm(true);
      return;
    }
    setShowRevokeConfirm(false);
    setRevokingAll(true);
    try {
      await api.post('/auth/logout-all');
      dispatch(logout());
      toast.info('Signed out of all devices');
      navigate('/login');
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to revoke active sessions.';
      setPwStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setRevokingAll(false);
    }
  };

  const handleBecomeHost = async () => {
    if (!showBecomeHostConfirm) {
      setShowBecomeHostConfirm(true);
      return;
    }
    setShowBecomeHostConfirm(false);
    setUpgrading(true);
    const result = await dispatch(becomeHost());
    if (becomeHost.fulfilled.match(result)) {
      toast.success('Host status enabled');
    } else {
      toast.error(typeof result.payload === 'string' ? result.payload : 'Failed to become host');
    }
    setUpgrading(false);
  };

  const handleTabKeyDown = (e, currentIndex) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (currentIndex + delta + TABS.length) % TABS.length;
    setActiveTab(TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const headerAvatarCandidate = (user?.avatar || '').trim();
  const headerAvatarSrc = headerAvatarCandidate && !validateAvatarUrl(headerAvatarCandidate)
    ? headerAvatarCandidate
    : '';

  const previewCandidate = form.avatar.trim();
  const previewUrlError = validateAvatarUrl(previewCandidate);
  const previewAvatarSrc = avatarPreviewUrl
    ? avatarPreviewUrl
    : (previewCandidate && !previewUrlError ? previewCandidate : '');

  const storedPhoneInvalid = Boolean(user?.phone && validatePhone(user.phone, { required: true }));
  const emailFormatValid = !validateEmail(user?.email || '');
  const memberSince = getMemberSince(user?.createdAt);
  const phoneDigitCount = sanitizePhoneInput(form.phone).length;
  const isHostOrAdmin = user?.isHost || user?.role === 'host' || user?.role === 'admin';

  const savedEmailBookings = user?.notificationPrefs?.emailBookings ?? true;
  const savedSecurityAlerts = user?.notificationPrefs?.securityAlerts ?? true;
  const savedMarketing = user?.notificationPrefs?.marketing ?? false;
  const savedTheme = user?.theme === 'dark' || user?.theme === 'light' ? user.theme : '';
  const hasUnsavedPrefs =
    prefs.emailBookings !== savedEmailBookings ||
    prefs.securityAlerts !== savedSecurityAlerts ||
    prefs.marketing !== savedMarketing ||
    (savedTheme !== '' && selectedTheme !== savedTheme);

  if (profileLoading && !user) {
    return (
      <div className="min-h-screen transition-colors py-8">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-2">
            <div className="h-8 w-56 rounded-lg shimmer" />
            <div className="h-4 w-80 max-w-full rounded-lg shimmer" />
          </div>
          <div className="card p-6 sm:p-8 flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full shimmer shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <div className="h-6 w-48 max-w-full rounded shimmer" />
              <div className="h-4 w-64 max-w-full rounded shimmer" />
              <div className="h-5 w-20 rounded shimmer" />
            </div>
          </div>
          <div className="h-10 w-80 max-w-full rounded-[10px] shimmer" />
          <div className="card p-6 sm:p-8 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="space-y-2">
                  <div className="h-3.5 w-24 rounded shimmer" />
                  <div className="h-11 w-full rounded-[10px] shimmer" />
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-16 rounded shimmer" />
              <div className="h-24 w-full rounded-[10px] shimmer" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user && profileLoadError) {
    return (
      <div className="min-h-screen transition-colors py-8">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="card p-8 text-center space-y-4" role="alert">
            <FiAlertCircle className="w-8 h-8 text-red-500 dark:text-red-400 mx-auto" aria-hidden="true" />
            <div>
              <h1 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
                Unable to load your profile
              </h1>
              <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">{profileLoadError}</p>
            </div>
            <button
              type="button"
              onClick={loadLatestProfile}
              className="btn-primary text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <FiRefreshCw className="w-4 h-4" aria-hidden="true" /> Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen transition-colors py-6 sm:py-8 overflow-x-clip">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Profile &amp; settings
            </h1>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">
              Update personal details, change your password, and manage account preferences
            </p>
          </div>
          {profileLoading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#7b7266] dark:text-[#8a847a]">
              <FiLoader className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Syncing account…
            </span>
          )}
        </div>

        {/* Non-blocking sync error banner */}
        {profileLoadError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words">{profileLoadError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadLatestProfile}
                className="text-xs font-medium underline hover:no-underline cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setProfileLoadError('')}
                className="p-1 rounded hover:bg-red-500/10 cursor-pointer"
              >
                <FiX className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Profile Header Card */}
        <section
          aria-label="Account summary"
          className="card p-5 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5"
        >
          <div className="flex gap-4 items-center min-w-0 w-full sm:w-auto">
            <Avatar
              src={headerAvatarSrc}
              name={user?.name || 'User'}
              alt={`${user?.name || 'User'} profile avatar`}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border border-[#1f1b16]/15 dark:border-[#efe9de]/15 shrink-0"
              textClassName="text-xl sm:text-2xl font-medium"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg sm:text-xl font-medium text-[#1f1b16] dark:text-[#efe9de] break-words">
                {user?.name || 'Account'}
              </h2>
              <p className="text-[#5e554a] dark:text-[#aaa398] text-sm break-all sm:break-words mt-0.5">
                {user?.email}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#efe9df] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  {isHostOrAdmin && <FiCheck className="w-3 h-3 text-primary-500" aria-hidden="true" />}
                  {getRoleLabel(user)}
                </span>
                {memberSince && (
                  <span className="text-xs text-[#7b7266] dark:text-[#8a847a]">
                    Member since {memberSince}
                  </span>
                )}
                {!isHostOrAdmin && (
                  showBecomeHostConfirm ? (
                    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[#5e554a] dark:text-[#aaa398]">Enable host mode?</span>
                      <button
                        type="button"
                        onClick={handleBecomeHost}
                        disabled={upgrading}
                        className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {upgrading ? 'Updating…' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBecomeHostConfirm(false)}
                        className="text-[#7b7266] dark:text-[#8a847a] hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleBecomeHost}
                      disabled={upgrading}
                      className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <FiAward className="w-3.5 h-3.5" aria-hidden="true" />
                      {upgrading ? 'Updating…' : 'Become a host'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 w-full sm:w-auto">
            {editing && activeTab === 'profile' ? (
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={saving}
                className="btn-secondary !py-2 text-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiX className="w-4 h-4" aria-hidden="true" /> Cancel editing
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartEdit}
                className="btn-secondary !py-2 text-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer"
              >
                <FiEdit2 className="w-4 h-4" aria-hidden="true" /> Edit details
              </button>
            )}
          </div>
        </section>

        {/* Accessible Scrollable Tab Bar */}
        <div
          role="tablist"
          aria-label="Profile settings sections"
          className="flex items-center gap-1 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-full sm:w-fit max-w-full overflow-x-auto no-scrollbar"
        >
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => { tabRefs.current[idx] = el; }}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative px-3.5 sm:px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'text-[#1f1b16] dark:text-[#efe9de]'
                    : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
                }`}
              >
                {isSelected && (
                  <m.span
                    layoutId="profile-tab-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-lg bg-[#fdfbf7] dark:bg-[#262421] shadow-soft border border-[#1f1b16]/5 dark:border-[#efe9de]/10"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
        {/* Tab 1: Personal Details */}
        {activeTab === 'profile' && (
          <m.section
            key="tab-panel-profile"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            id="panel-profile"
            role="tabpanel"
            aria-labelledby="tab-profile"
            className="card p-5 sm:p-8"
          >
            <form onSubmit={handleSaveProfile} noValidate className="space-y-6">
              {profileStatus && (
                <div
                  role={profileStatus.type === 'error' ? 'alert' : 'status'}
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-[10px] border text-sm ${
                    profileStatus.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                  }`}
                >
                  <span className="flex items-start gap-2 min-w-0">
                    {profileStatus.type === 'success'
                      ? <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      : <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
                    <span className="break-words">{profileStatus.message}</span>
                  </span>
                  <button
                    type="button"
                    aria-label="Dismiss message"
                    onClick={() => setProfileStatus(null)}
                    className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <FiX className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Full Name */}
                <div className="min-w-0">
                  <label
                    htmlFor="profile-name"
                    className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 flex items-center justify-between"
                  >
                    <span>
                      Full name {editing && <span className="text-primary-500" aria-hidden="true">*</span>}
                    </span>
                    {editing && (
                      <span className="text-[11px] tabular-nums text-[#7b7266] dark:text-[#8a847a]">
                        {form.name.trim().length}/{NAME_MAX_LENGTH}
                      </span>
                    )}
                  </label>
                  {editing ? (
                    <>
                      <input
                        id="profile-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={NAME_MAX_LENGTH}
                        disabled={saving}
                        value={form.name}
                        onChange={(e) => handleNameChange(e.target.value)}
                        onBlur={() => {
                          const err = validateName(form.name);
                          setFormErrors((prev) => ({ ...prev, name: err || undefined }));
                        }}
                        placeholder="Enter your full name"
                        aria-invalid={Boolean(formErrors.name)}
                        aria-describedby={formErrors.name ? 'profile-name-error' : undefined}
                        className={`input-field disabled:opacity-60 ${
                          formErrors.name ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                        }`}
                      />
                      {formErrors.name && (
                        <p id="profile-name-error" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                          {formErrors.name}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="min-h-[44px] flex items-center px-3.5 py-2.5 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] border border-[#1f1b16]/5 dark:border-[#efe9de]/5 text-sm text-[#1f1b16] dark:text-[#efe9de] break-words">
                      {user?.name || 'Not added'}
                    </p>
                  )}
                </div>

                {/* Email Address (Read-only, protected) */}
                <div className="min-w-0">
                  <label
                    htmlFor="profile-email"
                    className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 flex items-center justify-between gap-2"
                  >
                    <span>Email address</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#7b7266] dark:text-[#8a847a]">
                      <FiLock className="w-3 h-3" aria-hidden="true" /> Protected
                    </span>
                  </label>
                  <input
                    id="profile-email"
                    name="email"
                    type="email"
                    value={user?.email || ''}
                    readOnly
                    disabled
                    aria-describedby="profile-email-help"
                    className="input-field !bg-[#f7f4ee] dark:!bg-[#262421] !text-[#7b7266] dark:!text-[#8a847a] !border-[#1f1b16]/10 dark:!border-[#efe9de]/10 cursor-not-allowed"
                  />
                  <p id="profile-email-help" className="mt-1.5 text-xs text-[#7b7266] dark:text-[#8a847a]">
                    {emailFormatValid
                      ? 'Email cannot be edited here because account email verification is not enabled.'
                      : 'Account email format appears invalid. Please contact support.'}
                  </p>
                </div>

                {/* Phone Number */}
                <div className="min-w-0">
                  <label
                    htmlFor="profile-phone"
                    className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 flex items-center justify-between"
                  >
                    <span>
                      Phone number {editing && <span className="text-primary-500" aria-hidden="true">*</span>}
                    </span>
                    {editing && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          phoneDigitCount === 10
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#7b7266] dark:text-[#8a847a]'
                        }`}
                      >
                        {phoneDigitCount}/10 digits
                      </span>
                    )}
                  </label>
                  {editing ? (
                    <>
                      <input
                        id="profile-phone"
                        name="phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        required
                        disabled={saving}
                        value={form.phone}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        onBlur={() => {
                          const err = validatePhone(form.phone, { required: true });
                          setFormErrors((prev) => ({ ...prev, phone: err || undefined }));
                        }}
                        placeholder="9145632198"
                        aria-invalid={Boolean(formErrors.phone)}
                        aria-describedby="profile-phone-help"
                        className={`input-field tabular-nums disabled:opacity-60 ${
                          formErrors.phone ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                        }`}
                      />
                      {formErrors.phone ? (
                        <p id="profile-phone-help" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                          {formErrors.phone}
                        </p>
                      ) : phoneNotice ? (
                        <p id="profile-phone-help" role="status" className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
                          {phoneNotice}
                        </p>
                      ) : (
                        <p id="profile-phone-help" className="mt-1.5 text-xs text-[#7b7266] dark:text-[#8a847a]">
                          Enter exactly 10 digits (0–9 only), without +91 or spaces.
                        </p>
                      )}
                    </>
                  ) : (
                    <div>
                      <p className="min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] border border-[#1f1b16]/5 dark:border-[#efe9de]/5 text-sm text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                        <span className={user?.phone ? '' : 'text-[#7b7266] dark:text-[#8a847a]'}>
                          {user?.phone || 'Not added'}
                        </span>
                        {storedPhoneInvalid && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                            Update to 10 digits
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {/* Avatar Upload / HTTPS URL */}
                <div className="min-w-0">
                  <label
                    htmlFor="profile-avatar"
                    className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 flex items-center justify-between gap-2"
                  >
                    <span>Profile photo <span className="font-normal text-[#7b7266] dark:text-[#8a847a]">(optional)</span></span>
                    {editing && form.avatar && (
                      <button
                        type="button"
                        disabled={saving || uploadingAvatar}
                        onClick={() => handleAvatarChange('')}
                        className="text-[11px] font-medium text-[#7b7266] dark:text-[#8a847a] hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline cursor-pointer disabled:opacity-50"
                      >
                        Remove photo
                      </button>
                    )}
                  </label>
                  {editing ? (
                    <>
                      <div className="flex items-center gap-3">
                        {avatarPreviewUrl ? (
                          <img
                            src={avatarPreviewUrl}
                            alt="Uploading avatar preview"
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#1f1b16] shrink-0"
                          />
                        ) : (
                          <Avatar
                            src={previewAvatarSrc}
                            name={form.name || user?.name || 'User'}
                            alt="Avatar preview"
                            className="w-11 h-11 rounded-full object-cover border border-[#1f1b16]/15 dark:border-[#efe9de]/15 shrink-0"
                            textClassName="text-sm font-medium"
                          />
                        )}
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept={ALLOWED_IMAGE_ACCEPT}
                          onChange={handleAvatarFileSelect}
                          className="hidden"
                          id="profile-avatar-upload"
                        />
                        <button
                          type="button"
                          disabled={saving || uploadingAvatar}
                          onClick={() => avatarInputRef.current?.click()}
                          className="btn-secondary !py-2 !px-3 text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {uploadingAvatar ? (
                            <>
                              <FiLoader className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Uploading…
                            </>
                          ) : (
                            <>
                              <FiUpload className="w-3.5 h-3.5" aria-hidden="true" /> Upload
                            </>
                          )}
                        </button>
                        <input
                          id="profile-avatar"
                          name="avatar"
                          type="url"
                          spellCheck={false}
                          disabled={saving || uploadingAvatar}
                          value={form.avatar}
                          onChange={(e) => handleAvatarChange(e.target.value)}
                          onBlur={() => {
                            const err = validateAvatarUrl(form.avatar);
                            setFormErrors((prev) => ({ ...prev, avatar: err || undefined }));
                          }}
                          placeholder="https://ik.imagekit.io/your-avatar.webp"
                          aria-invalid={Boolean(formErrors.avatar)}
                          aria-describedby="profile-avatar-help"
                          className={`input-field min-w-0 disabled:opacity-60 ${
                            formErrors.avatar ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                          }`}
                        />
                      </div>
                      {formErrors.avatar ? (
                        <p id="profile-avatar-help" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                          {formErrors.avatar}
                        </p>
                      ) : (
                        <p id="profile-avatar-help" className="mt-1.5 text-xs text-[#7b7266] dark:text-[#8a847a]">
                          Upload a JPEG, PNG, WebP, or GIF (max 5 MB) to ImageKit, or paste an https:// link.
                        </p>
                      )}
                    </>
                  ) : (
                    <p
                      title={user?.avatar || undefined}
                      className={`min-h-[44px] flex items-center px-3.5 py-2.5 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] border border-[#1f1b16]/5 dark:border-[#efe9de]/5 text-sm truncate ${
                        user?.avatar ? 'text-[#1f1b16] dark:text-[#efe9de]' : 'text-[#7b7266] dark:text-[#8a847a]'
                      }`}
                    >
                      {user?.avatar || 'No custom photo set (showing initials)'}
                    </p>
                  )}
                </div>

                {/* Bio */}
                <div className="md:col-span-2 min-w-0">
                  <label
                    htmlFor="profile-bio"
                    className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 flex items-center justify-between"
                  >
                    <span>Bio <span className="font-normal text-[#7b7266] dark:text-[#8a847a]">(optional)</span></span>
                    {editing && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          form.bio.length >= BIO_MAX_LENGTH
                            ? 'text-red-600 dark:text-red-400'
                            : form.bio.length >= BIO_MAX_LENGTH - 50
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-[#7b7266] dark:text-[#8a847a]'
                        }`}
                      >
                        {form.bio.length}/{BIO_MAX_LENGTH}
                      </span>
                    )}
                  </label>
                  {editing ? (
                    <>
                      <textarea
                        id="profile-bio"
                        name="bio"
                        rows={4}
                        maxLength={BIO_MAX_LENGTH}
                        disabled={saving}
                        value={form.bio}
                        onChange={(e) => handleBioChange(e.target.value)}
                        onBlur={() => {
                          const err = validateBio(form.bio);
                          setFormErrors((prev) => ({ ...prev, bio: err || undefined }));
                        }}
                        placeholder="Share a short note about your travel style or hosting background"
                        aria-invalid={Boolean(formErrors.bio)}
                        aria-describedby="profile-bio-help"
                        className={`input-field resize-y min-h-[108px] disabled:opacity-60 ${
                          formErrors.bio ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                        }`}
                      />
                      {formErrors.bio ? (
                        <p id="profile-bio-help" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                          {formErrors.bio}
                        </p>
                      ) : (
                        <p id="profile-bio-help" className="mt-1.5 text-xs text-[#7b7266] dark:text-[#8a847a]">
                          Shown on your profile and host listings (up to {BIO_MAX_LENGTH} characters).
                        </p>
                      )}
                    </>
                  ) : (
                    <p
                      className={`px-3.5 py-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] border border-[#1f1b16]/5 dark:border-[#efe9de]/5 min-h-[88px] text-sm whitespace-pre-wrap break-words leading-relaxed ${
                        user?.bio ? 'text-[#1f1b16] dark:text-[#efe9de]' : 'text-[#7b7266] dark:text-[#8a847a]'
                      }`}
                    >
                      {user?.bio || 'No bio added yet'}
                    </p>
                  )}
                </div>
              </div>

              {editing && (
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={saving}
                    className="btn-secondary text-sm w-full sm:w-auto cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary text-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer"
                  >
                    {saving ? (
                      <>
                        <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" /> Saving changes…
                      </>
                    ) : (
                      <>
                        <FiSave className="w-4 h-4" aria-hidden="true" /> Save Changes
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </m.section>
        )}

        {/* Tab 2: Password & Security */}
        {activeTab === 'security' && (
          <m.div
            key="tab-panel-security"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            id="panel-security"
            role="tabpanel"
            aria-labelledby="tab-security"
            className="space-y-6"
          >
            <form onSubmit={handlePasswordSubmit} noValidate className="card p-5 sm:p-8 space-y-5">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Change password</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-1">
                  Minimum {PASSWORD_MIN_LENGTH} characters and different from your current password. Updating your password signs out other active devices.
                </p>
              </div>

              {pwStatus && (
                <div
                  role={pwStatus.type === 'error' ? 'alert' : 'status'}
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-[10px] border text-sm ${
                    pwStatus.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                  }`}
                >
                  <span className="flex items-start gap-2 min-w-0">
                    {pwStatus.type === 'success'
                      ? <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      : <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
                    <span className="break-words">{pwStatus.message}</span>
                  </span>
                  <button
                    type="button"
                    aria-label="Dismiss message"
                    onClick={() => setPwStatus(null)}
                    className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <FiX className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Current password */}
              <div>
                <label htmlFor="current-password" className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 block">
                  Current password <span className="text-primary-500" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    name="currentPassword"
                    type={showPwFields.current ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={savingPw}
                    value={pwForm.currentPassword}
                    onChange={(e) => {
                      setPwForm((prev) => ({ ...prev, currentPassword: e.target.value }));
                      setPwErrors((prev) => ({ ...prev, currentPassword: undefined }));
                      setPwStatus(null);
                    }}
                    placeholder="Enter current password"
                    aria-invalid={Boolean(pwErrors.currentPassword)}
                    aria-describedby={pwErrors.currentPassword ? 'current-password-error' : undefined}
                    className={`input-field pr-11 disabled:opacity-60 ${
                      pwErrors.currentPassword ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={showPwFields.current ? 'Hide current password' : 'Show current password'}
                    onClick={() => setShowPwFields((prev) => ({ ...prev, current: !prev.current }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer"
                  >
                    {showPwFields.current ? <FiEyeOff className="w-4 h-4" aria-hidden="true" /> : <FiEye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
                {pwErrors.currentPassword && (
                  <p id="current-password-error" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                    {pwErrors.currentPassword}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* New password */}
                <div>
                  <label htmlFor="new-password" className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 block">
                    New password <span className="text-primary-500" aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      name="newPassword"
                      type={showPwFields.next ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      disabled={savingPw}
                      value={pwForm.newPassword}
                      onChange={(e) => {
                        setPwForm((prev) => ({ ...prev, newPassword: e.target.value }));
                        setPwErrors((prev) => ({ ...prev, newPassword: undefined, confirmPassword: undefined }));
                        setPwStatus(null);
                      }}
                      placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
                      aria-invalid={Boolean(pwErrors.newPassword)}
                      aria-describedby={pwErrors.newPassword ? 'new-password-error' : undefined}
                      className={`input-field pr-11 disabled:opacity-60 ${
                        pwErrors.newPassword ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={showPwFields.next ? 'Hide new password' : 'Show new password'}
                      onClick={() => setShowPwFields((prev) => ({ ...prev, next: !prev.next }))}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer"
                    >
                      {showPwFields.next ? <FiEyeOff className="w-4 h-4" aria-hidden="true" /> : <FiEye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                  {pwErrors.newPassword && (
                    <p id="new-password-error" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                      {pwErrors.newPassword}
                    </p>
                  )}
                </div>

                {/* Confirm new password */}
                <div>
                  <label htmlFor="confirm-password" className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1.5 block">
                    Confirm new password <span className="text-primary-500" aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      name="confirmPassword"
                      type={showPwFields.confirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      disabled={savingPw}
                      value={pwForm.confirmPassword}
                      onChange={(e) => {
                        setPwForm((prev) => ({ ...prev, confirmPassword: e.target.value }));
                        setPwErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        setPwStatus(null);
                      }}
                      placeholder="Re-enter new password"
                      aria-invalid={Boolean(pwErrors.confirmPassword)}
                      aria-describedby={pwErrors.confirmPassword ? 'confirm-password-error' : undefined}
                      className={`input-field pr-11 disabled:opacity-60 ${
                        pwErrors.confirmPassword ? '!border-red-500 focus:!border-red-500 focus:!ring-red-500/20' : ''
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={showPwFields.confirm ? 'Hide confirm password' : 'Show confirm password'}
                      onClick={() => setShowPwFields((prev) => ({ ...prev, confirm: !prev.confirm }))}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer"
                    >
                      {showPwFields.confirm ? <FiEyeOff className="w-4 h-4" aria-hidden="true" /> : <FiEye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                  {pwErrors.confirmPassword && (
                    <p id="confirm-password-error" role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                      {pwErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="btn-primary text-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer"
                >
                  {savingPw ? (
                    <>
                      <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" /> Changing password…
                    </>
                  ) : (
                    'Change Password'
                  )}
                </button>
              </div>
            </form>

            {/* Active Sessions */}
            <div className="card p-5 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Active sessions</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-1">
                  Revoke refresh tokens across all browsers and signed-in devices, including this one.
                </p>
              </div>
              {showRevokeConfirm ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowRevokeConfirm(false)}
                    disabled={revokingAll}
                    className="btn-secondary text-sm !py-2 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeAllSessions}
                    disabled={revokingAll}
                    className="px-4 py-2 rounded-[10px] text-sm font-medium bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {revokingAll ? 'Signing out…' : 'Confirm sign out'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRevokeAllSessions}
                  disabled={revokingAll}
                  className="btn-secondary text-sm !text-red-600 dark:!text-red-400 cursor-pointer shrink-0 w-full sm:w-auto"
                >
                  Sign out all devices
                </button>
              )}
            </div>
          </m.div>
        )}

        {/* Tab 3: Preferences */}
        {activeTab === 'preferences' && (
          <m.section
            key="tab-panel-preferences"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            id="panel-preferences"
            role="tabpanel"
            aria-labelledby="tab-preferences"
            className="card p-5 sm:p-8 space-y-6"
          >
            {prefsStatus && (
              <div
                role={prefsStatus.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start justify-between gap-3 p-3.5 rounded-[10px] border text-sm ${
                  prefsStatus.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                }`}
              >
                <span className="flex items-start gap-2 min-w-0">
                  {prefsStatus.type === 'success'
                    ? <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    : <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
                  <span className="break-words">{prefsStatus.message}</span>
                </span>
                <button
                  type="button"
                  aria-label="Dismiss message"
                  onClick={() => setPrefsStatus(null)}
                  className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <FiX className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Theme Selection (Dark / Light) */}
            <div className="space-y-3 pb-6 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Appearance</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">
                  Preview immediately and save to keep your theme synced to your account across devices.
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="Theme preference"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                {[
                  { id: 'dark', label: 'Dark', desc: 'Architectural dark stone palette', icon: FiMoon },
                  { id: 'light', label: 'Light', desc: 'Warm daylight parchment palette', icon: FiSun }
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleThemeSelect(opt.id)}
                      className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-primary-500 bg-primary-500/5 dark:bg-primary-500/10'
                          : 'border-[#1f1b16]/10 dark:border-[#efe9de]/10 bg-[#f7f4ee]/60 dark:bg-[#262421]/60 hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-primary-500 text-white'
                            : 'bg-[#efe9df] dark:bg-[#1c1a18] text-[#5e554a] dark:text-[#aaa398]'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">{opt.label}</p>
                        <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">{opt.desc}</p>
                      </div>
                      {active && <FiCheck className="w-4 h-4 text-primary-500 shrink-0 mt-0.5" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notification Preferences */}
            <div className="space-y-4 pb-6 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Email &amp; booking notifications</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">
                  Control which email updates are sent to your account address.
                </p>
              </div>
              <div className="space-y-3">
                {[
                  {
                    key: 'emailBookings',
                    title: 'Booking confirmations & alerts',
                    desc: 'Reservation confirmations, host booking notifications, and payment receipts'
                  },
                  {
                    key: 'securityAlerts',
                    title: 'Security alerts',
                    desc: 'Preference flag for password and session security notices'
                  },
                  {
                    key: 'marketing',
                    title: 'Destination dispatches',
                    desc: 'Seasonal villa and cabin additions across India'
                  }
                ].map((item) => {
                  const checked = Boolean(prefs[item.key]);
                  const inputId = `pref-${item.key}`;
                  return (
                    <label
                      key={item.key}
                      htmlFor={inputId}
                      className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#f7f4ee]/60 dark:bg-[#262421]/60 border border-[#1f1b16]/5 dark:border-[#efe9de]/5 cursor-pointer hover:border-[#1f1b16]/15 dark:hover:border-[#efe9de]/15 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">{item.title}</p>
                        <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">{item.desc}</p>
                      </div>
                      <span className="relative inline-flex items-center shrink-0 mt-0.5">
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }));
                            setPrefsStatus(null);
                          }}
                          className="sr-only peer"
                        />
                        <span className="w-10 h-6 rounded-full bg-[#cec4b8] dark:bg-[#35312b] peer-checked:bg-primary-500 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/40" />
                        <span className="absolute left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Region & Currency Info (read-only; only English & INR supported) */}
            <div className="p-4 rounded-xl bg-[#f7f4ee]/60 dark:bg-[#262421]/60 border border-[#1f1b16]/5 dark:border-[#efe9de]/5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a]">Language</p>
                  <p className="text-[#1f1b16] dark:text-[#efe9de] font-medium mt-0.5">English</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a]">Currency</p>
                  <p className="text-[#1f1b16] dark:text-[#efe9de] font-medium mt-0.5">INR (₹)</p>
                </div>
              </div>
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-2">
                Homexa currently operates in English with INR (₹) pricing and Razorpay checkout.
              </p>
            </div>

            {/* Save / Reset Controls */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#7b7266] dark:text-[#8a847a]">
                {hasUnsavedPrefs ? 'You have unsaved preference changes.' : 'Preferences are synced with your account.'}
              </span>
              <div className="flex flex-col-reverse sm:flex-row gap-3">
                {hasUnsavedPrefs && (
                  <button
                    type="button"
                    onClick={handleResetPrefs}
                    disabled={savingPrefs}
                    className="btn-secondary text-sm w-full sm:w-auto cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  disabled={savingPrefs}
                  className="btn-primary text-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer"
                >
                  {savingPrefs ? (
                    <>
                      <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" /> Saving…
                    </>
                  ) : (
                    <>
                      <FiSave className="w-4 h-4" aria-hidden="true" /> Save preferences
                    </>
                  )}
                </button>
              </div>
            </div>
          </m.section>
        )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Profile;
