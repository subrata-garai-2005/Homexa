import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { updateProfile, changePassword, becomeHost, logout } from '../../store/slices/authSlice';
import { useTheme } from '../../context/ThemeContext';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import { getAvatarDataUri, handleImageFallback } from '../../utils/media';
import { FiUser, FiLock, FiSliders, FiSave, FiAward, FiCheck, FiEdit2, FiEye, FiEyeOff } from 'react-icons/fi';

const Profile = () => {
  const { user } = useSelector(s => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState('profile');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [showBecomeHostConfirm, setShowBecomeHostConfirm] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    avatar: user?.avatar || ''
  });
  const [prevUser, setPrevUser] = useState(user);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  const [prefs, setPrefs] = useState({
    emailBookings: user?.notificationPrefs?.emailBookings ?? true,
    securityAlerts: user?.notificationPrefs?.securityAlerts ?? true,
    marketing: user?.notificationPrefs?.marketing ?? false
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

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
  }

  const handleSaveProfile = async () => {
    if (!form.name.trim()) {
      toast.warning('Name cannot be empty');
      return;
    }
    setSaving(true);
    const result = await dispatch(updateProfile(form));
    if (updateProfile.fulfilled.match(result)) {
      toast.success('Profile updated');
      setEditing(false);
    } else {
      toast.error(result.payload || 'Failed to update profile');
    }
    setSaving(false);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      toast.warning('New password must be at least 6 characters');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.warning('New passwords do not match');
      return;
    }
    setSavingPw(true);
    const result = await dispatch(changePassword({
      currentPassword: pwForm.currentPassword,
      newPassword: pwForm.newPassword
    }));
    if (changePassword.fulfilled.match(result)) {
      toast.success('Password updated');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } else {
      toast.error(result.payload || 'Could not update password');
    }
    setSavingPw(false);
  };

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    const result = await dispatch(updateProfile({ notificationPrefs: prefs }));
    if (updateProfile.fulfilled.match(result)) {
      toast.success('Preferences saved');
    } else {
      toast.error(result.payload || 'Failed to save preferences');
    }
    setSavingPrefs(false);
  };

  const handleRevokeAllSessions = async () => {
    setRevokingAll(true);
    try {
      await api.post('/auth/logout-all');
      dispatch(logout());
      toast.info('Signed out of all devices');
      navigate('/login');
    } catch {
      toast.error('Failed to revoke active sessions');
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
      toast.error(result.payload || 'Failed to become host');
    }
    setUpgrading(false);
  };

  const fallbackAvatar = getAvatarDataUri(user?.name);

  return (
    <div className="min-h-screen transition-colors py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Profile &amp; settings</h1>
          <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">
            Update personal details, change your password, and manage account preferences
          </p>
        </div>

        {/* Account Header Card */}
        <div className="card p-6 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex gap-4 items-center">
            <img
              src={user?.avatar || fallbackAvatar}
              onError={handleImageFallback(fallbackAvatar)}
              alt={user?.name || 'Profile avatar'}
              className="w-16 h-16 rounded-full object-cover border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
            />
            <div>
              <h2 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">{user?.name}</h2>
              <p className="text-[#5e554a] dark:text-[#aaa398] text-sm">{user?.email}</p>
              <div className="flex items-center gap-2.5 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#efe9df] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] capitalize">
                  {user?.isHost && <FiCheck className="w-3 h-3 text-primary-500" />}
                  {user?.role === 'admin' ? 'Admin' : user?.isHost ? 'Host' : 'Guest'}
                </span>
                {!user?.isHost && (
                  showBecomeHostConfirm ? (
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-[#5e554a] dark:text-[#aaa398]">Enable host mode?</span>
                      <button onClick={handleBecomeHost} disabled={upgrading} className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">
                        {upgrading ? 'Updating…' : 'Confirm'}
                      </button>
                      <button onClick={() => setShowBecomeHostConfirm(false)} className="text-[#7b7266] hover:underline cursor-pointer">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button onClick={handleBecomeHost} disabled={upgrading} className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-1 cursor-pointer">
                      <FiAward className="w-3.5 h-3.5" /> {upgrading ? 'Updating…' : 'Become a host'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          {activeTab === 'profile' && (
            <button onClick={() => setEditing(!editing)} className="btn-secondary !py-2 text-sm inline-flex items-center gap-2 cursor-pointer">
              <FiEdit2 className="w-4 h-4" /> {editing ? 'Cancel' : 'Edit details'}
            </button>
          )}
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {[
            { id: 'profile', label: 'Personal details', icon: FiUser },
            { id: 'security', label: 'Password & security', icon: FiLock },
            { id: 'preferences', label: 'Preferences', icon: FiSliders }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Personal Details */}
        {activeTab === 'profile' && (
          <div className="card p-6 sm:p-8 space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Full name</label>
                {editing ? (
                  <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="input-field" placeholder="Your name" />
                ) : (
                  <p className="p-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] text-sm text-[#1f1b16] dark:text-[#efe9de]">{user?.name}</p>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Email address</label>
                <p className="p-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] text-sm text-[#7b7266] dark:text-[#8a847a]">{user?.email}</p>
              </div>

              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Phone number</label>
                {editing ? (
                  <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" className="input-field" />
                ) : (
                  <p className="p-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] text-sm text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{user?.phone || 'Not added'}</p>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Avatar image URL</label>
                {editing ? (
                  <input value={form.avatar} onChange={e => setForm({ ...form, avatar: e.target.value })} placeholder="https://..." className="input-field" />
                ) : (
                  <p className="p-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] text-sm text-[#1f1b16] dark:text-[#efe9de] truncate">{user?.avatar || 'Initials monogram'}</p>
                )}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Bio</label>
              {editing ? (
                <textarea value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} rows={4} placeholder="Travel preferences or hosting background" className="input-field resize-none" />
              ) : (
                <p className="p-3 bg-[#f7f4ee] dark:bg-[#262421] rounded-[10px] min-h-[84px] text-sm text-[#1f1b16] dark:text-[#efe9de]">{user?.bio || 'No bio added'}</p>
              )}
            </div>

            {editing && (
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setEditing(false)} className="btn-secondary text-sm cursor-pointer">Cancel</button>
                <button onClick={handleSaveProfile} disabled={saving} className="btn-primary text-sm inline-flex items-center gap-2 cursor-pointer">
                  <FiSave className="w-4 h-4" /> {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Password & Security */}
        {activeTab === 'security' && (
          <div className="space-y-6">
            <form onSubmit={handlePasswordSubmit} className="card p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Change password</h3>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">Updating your password signs out other active sessions.</p>
                </div>
                <button type="button" onClick={() => setShowPw(!showPw)} className="text-xs text-[#5e554a] dark:text-[#aaa398] inline-flex items-center gap-1 cursor-pointer">
                  {showPw ? <><FiEyeOff className="w-3.5 h-3.5" /> Hide</> : <><FiEye className="w-3.5 h-3.5" /> Show</>}
                </button>
              </div>

              <div>
                <label htmlFor="current-password" className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Current password</label>
                <input
                  id="current-password"
                  type={showPw ? 'text' : 'password'}
                  required
                  value={pwForm.currentPassword}
                  onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="input-field"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="new-password" className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">New password</label>
                  <input
                    id="new-password"
                    type={showPw ? 'text' : 'password'}
                    required
                    value={pwForm.newPassword}
                    onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    placeholder="At least 6 characters"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-password" className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5 block">Confirm new password</label>
                  <input
                    id="confirm-password"
                    type={showPw ? 'text' : 'password'}
                    required
                    value={pwForm.confirmPassword}
                    onChange={e => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button type="submit" disabled={savingPw} className="btn-primary text-sm cursor-pointer">
                  {savingPw ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>

            <div className="card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Active sessions</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">
                  Revoke refresh tokens across all browsers and signed-in devices.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRevokeAllSessions}
                disabled={revokingAll}
                className="btn-secondary text-sm text-red-600 dark:text-red-400 cursor-pointer shrink-0"
              >
                {revokingAll ? 'Signing out…' : 'Sign out all devices'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Preferences */}
        {activeTab === 'preferences' && (
          <div className="card p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-5 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <div>
                <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Appearance</h3>
                <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">Switch between warm daylight and dark stone themes</p>
              </div>
              <button type="button" onClick={toggleTheme} className="btn-secondary text-sm cursor-pointer">
                {isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              </button>
            </div>

            <div className="space-y-4">
              <h3 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Email notifications</h3>
              {[
                { key: 'emailBookings', title: 'Booking confirmations & receipts', desc: 'Reservation updates, check-in notes, and Razorpay receipts' },
                { key: 'securityAlerts', title: 'Security alerts', desc: 'Notices when your password or session status changes' },
                { key: 'marketing', title: 'Destination dispatches', desc: 'Seasonal villa and cabin additions across India' }
              ].map(item => (
                <label key={item.key} className="flex items-start justify-between gap-4 cursor-pointer py-1">
                  <div>
                    <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">{item.title}</p>
                    <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[item.key])}
                    onChange={e => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#e02e4f] cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div>
              <button type="button" onClick={handleSavePrefs} disabled={savingPrefs} className="btn-primary text-sm cursor-pointer">
                {savingPrefs ? 'Saving…' : 'Save preferences'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;
