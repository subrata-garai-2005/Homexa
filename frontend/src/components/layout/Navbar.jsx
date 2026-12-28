import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { AnimatePresence, m } from 'motion/react';
import { logoutUser } from '../../store/slices/authSlice';
import { useTheme } from '../../context/ThemeContext';
import { getAvatarDataUri, handleImageFallback } from '../../utils/media';
import { EASE_EDITORIAL, SPRING_PILL } from '../../utils/motion';
import {
  FiSearch,
  FiHeart,
  FiUser,
  FiLogOut,
  FiHome,
  FiPlusCircle,
  FiCalendar,
  FiMap,
  FiMenu,
  FiX,
  FiSun,
  FiMoon,
  FiLayout,
  FiShield,
  FiInfo,
  FiLayers,
  FiMail
} from 'react-icons/fi';

const Navbar = () => {
  const { isAuthenticated, user } = useSelector(s => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    if (profileOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileOpen]);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    setProfileOpen(false);
    navigate('/');
  };

  const navLinks = [
    { to: '/properties', label: 'Stays', icon: FiHome },
    { to: '/map', label: 'Map', icon: FiMap },
    { to: '/services', label: 'Services', icon: FiLayers },
    { to: '/about', label: 'About', icon: FiInfo },
    { to: '/contact', label: 'Contact', icon: FiMail },
  ];

  const fallbackAvatar = getAvatarDataUri(user?.name);
  const isAdmin = user?.role === 'admin';
  const isHost = Boolean(user?.isHost || user?.role === 'host' || isAdmin);
  const roleLabel = isAdmin ? 'Admin' : isHost ? (user?.hostVerified ? 'Verified Host' : 'Host') : 'Guest';

  return (
    <nav className="sticky top-0 z-50 bg-[#fdfbf7]/95 dark:bg-[#161513]/95 backdrop-blur-md border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors duration-150">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center text-white font-semibold text-base">
              H
            </div>
            <span className="font-display font-semibold text-[18px] tracking-tight text-[#1f1b16] dark:text-[#efe9de]">
              Homexa
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map(link => {
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`relative px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'text-[#1f1b16] dark:text-[#efe9de]'
                      : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
                  }`}
                >
                  {active && (
                    <m.span
                      layoutId="desktop-nav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-lg bg-[#efe9df] dark:bg-[#262421] z-0"
                    />
                  )}
                  <span className="relative z-10">{link.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2">
            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
              title="Quick Search (Ctrl+K)"
              aria-label="Quick search (Ctrl+K)"
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#efe9df]/80 dark:bg-[#262421] hover:bg-[#efe9df] dark:hover:bg-[#312e2a] text-[#5e554a] dark:text-[#aaa398] text-xs font-medium border border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FiSearch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Search</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#fdfbf7] dark:bg-[#161513] text-[10px] font-medium text-[#7b7266] dark:text-[#8a847a] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                ⌘K
              </kbd>
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors cursor-pointer"
            >
              {isDark ? <FiSun className="w-4 h-4" /> : <FiMoon className="w-4 h-4" />}
            </button>

            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] px-3 py-2 rounded-lg transition-colors"
                >
                  <FiLayout className="w-4 h-4" /> Dashboard
                </Link>
                {isHost ? (
                  <Link
                    to="/host"
                    className="hidden md:flex items-center gap-1.5 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] px-3 py-2 rounded-lg transition-colors"
                  >
                    <FiHome className="w-4 h-4" /> Host
                  </Link>
                ) : (
                  <Link
                    to="/host/new"
                    className="hidden md:flex items-center gap-1.5 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] px-3 py-2 rounded-lg transition-colors"
                  >
                    <FiPlusCircle className="w-4 h-4" /> Become a host
                  </Link>
                )}
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="hidden md:flex items-center gap-1.5 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] px-3 py-2 rounded-lg transition-colors"
                  >
                    <FiShield className="w-4 h-4" /> Admin
                  </Link>
                )}
                <Link
                  to="/wishlist"
                  className="p-2 rounded-lg hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors"
                  title="Wishlist"
                  aria-label="Wishlist"
                >
                  <FiHeart className="w-4 h-4" />
                </Link>

                <div className="relative" ref={profileRef}>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-label="Account menu"
                    aria-expanded={profileOpen}
                    className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-lg border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:border-[#1f1b16]/20 dark:hover:border-[#efe9de]/20 transition-colors bg-[#fdfbf7] dark:bg-[#1c1a18] cursor-pointer"
                  >
                    <FiMenu className="w-4 h-4 text-[#5e554a] dark:text-[#aaa398] ml-0.5" />
                    <img
                      src={user?.avatar || fallbackAvatar}
                      onError={handleImageFallback(fallbackAvatar)}
                      alt={user?.name || 'Account avatar'}
                      className="w-7 h-7 rounded-md object-cover"
                    />
                  </button>
                  <AnimatePresence>
                    {profileOpen && (
                      <m.div
                        initial={{ opacity: 0, y: -6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                        transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
                        className="absolute right-0 mt-2 w-64 origin-top-right bg-[#fdfbf7] dark:bg-[#1c1a18] rounded-xl shadow-large border border-[#1f1b16]/10 dark:border-[#efe9de]/10 py-1.5 z-50 text-[#1f1b16] dark:text-[#efe9de]"
                      >
                      <div className="px-4 py-2.5 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                        <p className="font-medium text-sm text-[#1f1b16] dark:text-[#efe9de] truncate">{user?.name}</p>
                        <p className="text-xs text-[#7b7266] dark:text-[#8a847a] truncate">{user?.email}</p>
                        <span className="inline-flex mt-1.5 text-[11px] px-2 py-0.5 rounded bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] font-medium">
                          {roleLabel}
                        </span>
                      </div>
                      <div className="py-1">
                        <Link to="/dashboard" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                          <FiLayout className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> {isHost ? 'My dashboard' : 'Guest dashboard'}
                        </Link>
                        <Link to="/bookings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                          <FiCalendar className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> My trips
                        </Link>
                        <Link to="/wishlist" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                          <FiHeart className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> Wishlist
                        </Link>
                        {isHost ? (
                          <Link to="/host" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                            <FiHome className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> Host dashboard
                          </Link>
                        ) : (
                          <Link to="/host/new" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                            <FiPlusCircle className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> List your property
                          </Link>
                        )}
                        {isAdmin && (
                          <Link to="/admin" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                            <FiShield className="w-4 h-4 text-primary-500" /> Admin dashboard
                          </Link>
                        )}
                        <Link to="/profile" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm">
                          <FiUser className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" /> Profile &amp; settings
                        </Link>
                        <div className="my-1 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10" />
                        <button
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-4 py-2 hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] text-sm text-left text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <FiLogOut className="w-4 h-4" /> Log out
                        </button>
                      </div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] px-3 py-2 transition-colors"
                >
                  Log in
                </Link>
                <Link to="/register" className="btn-primary !py-2 !px-4 text-sm">
                  Sign up
                </Link>
              </>
            )}

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="lg:hidden p-2 rounded-lg hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] cursor-pointer"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <FiX className="w-5 h-5" /> : <FiMenu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        <AnimatePresence>
          {mobileOpen && (
            <m.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
              className="lg:hidden py-3 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10"
            >
            <div className="flex flex-col gap-1 bg-[#efe9df]/50 dark:bg-[#1c1a18] p-2 rounded-xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              {navLinks.map(link => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors ${
                    location.pathname === link.to
                      ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de]'
                      : 'text-[#5e554a] dark:text-[#aaa398] hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421]'
                  }`}
                >
                  <link.icon className="w-4 h-4 shrink-0" />
                  {link.label}
                </Link>
              ))}

              <button
                type="button"
                onClick={toggleTheme}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] cursor-pointer transition-colors text-left"
              >
                <span className="flex items-center gap-2.5">
                  {isDark ? <FiSun className="w-4 h-4" /> : <FiMoon className="w-4 h-4" />}
                  <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]">
                  {isDark ? 'Dark' : 'Light'}
                </span>
              </button>

              {isAuthenticated ? (
                <>
                  <div className="my-1 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10" />
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                    <FiLayout className="w-4 h-4 text-[#7b7266]" /> {isHost ? 'My dashboard' : 'Guest dashboard'}
                  </Link>
                  <Link to="/bookings" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                    <FiCalendar className="w-4 h-4 text-[#7b7266]" /> My trips
                  </Link>
                  <Link to="/wishlist" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                    <FiHeart className="w-4 h-4 text-[#7b7266]" /> Wishlist
                  </Link>
                  {isHost ? (
                    <Link to="/host" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                      <FiHome className="w-4 h-4 text-[#7b7266]" /> Host dashboard
                    </Link>
                  ) : (
                    <Link to="/host/new" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                      <FiPlusCircle className="w-4 h-4 text-[#7b7266]" /> Become a host
                    </Link>
                  )}
                  {isAdmin && (
                    <Link to="/admin" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                      <FiShield className="w-4 h-4 text-primary-500" /> Admin dashboard
                    </Link>
                  )}
                  <Link to="/profile" onClick={() => setMobileOpen(false)} className="px-3.5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5">
                    <FiUser className="w-4 h-4 text-[#7b7266]" /> Profile &amp; settings
                  </Link>
                  <button
                    onClick={() => { setMobileOpen(false); handleLogout(); }}
                    className="px-3.5 py-2.5 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <FiLogOut className="w-4 h-4" /> Log out
                  </button>
                </>
              ) : (
                <div className="pt-2 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex flex-col gap-2 mt-1">
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary text-center text-sm">
                    Log in
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary text-center text-sm">
                    Sign up
                  </Link>
                </div>
              )}
            </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
};

export default Navbar;
