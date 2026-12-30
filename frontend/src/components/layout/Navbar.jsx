import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { AnimatePresence, m } from 'motion/react';
import { logoutUser } from '../../store/slices/authSlice';
import { useTheme } from '../../context/ThemeContext';
import Avatar from '../ui/Avatar';
import BrandMark from '../ui/BrandMark';
import { EASE_EDITORIAL, SPRING_PILL } from '../../utils/motion';
import {
  FiSearch,
  FiHeart,
  FiUser,
  FiLogOut,
  FiHome,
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
  FiMail,
  FiChevronDown,
  FiChevronRight
} from 'react-icons/fi';

const NAV_LINKS = [
  { to: '/properties', label: 'Stays', icon: FiHome, matchPrefix: true },
  { to: '/map', label: 'Map', icon: FiMap },
  { to: '/services', label: 'Services', icon: FiLayers },
  { to: '/about', label: 'About', icon: FiInfo },
  { to: '/contact', label: 'Contact', icon: FiMail },
];

const isPathActive = (pathname, target, matchPrefix = false) =>
  matchPrefix ? pathname === target || pathname.startsWith(`${target}/`) : pathname === target;

const MenuRow = ({ to, onClick, icon: Icon, label, active = false, accent = false }) => (
  <Link
    to={to}
    role="menuitem"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={`group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] font-medium transition-colors duration-150 ${
      active
        ? 'bg-[#efe9df] dark:bg-[#2a2622] text-[#1f1b16] dark:text-[#efe9de]'
        : 'text-[#352f28] dark:text-[#dfd8cc] hover:bg-[#f2ece2] dark:hover:bg-[#26231f]'
    }`}
  >
    <span className="flex items-center gap-2.5 min-w-0">
      <span
        className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
          accent
            ? 'bg-primary-500/12 text-primary-600 dark:text-primary-400'
            : active
              ? 'bg-[#fdfbf7] dark:bg-[#34302b] text-[#1f1b16] dark:text-[#efe9de]'
              : 'bg-[#efe9df]/80 dark:bg-[#26231f] text-[#6d6357] dark:text-[#9c9285] group-hover:text-[#1f1b16] dark:group-hover:text-[#efe9de]'
        }`}
      >
        <Icon className="w-[15px] h-[15px]" aria-hidden="true" />
      </span>
      <span className="truncate">{label}</span>
    </span>
    <FiChevronRight
      className={`w-3.5 h-3.5 shrink-0 transition-[opacity,transform] duration-150 ${
        active
          ? 'text-primary-500 opacity-100'
          : 'text-[#9c9285] dark:text-[#6f685f] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0'
      }`}
      aria-hidden="true"
    />
  </Link>
);

const Navbar = () => {
  const { isAuthenticated, user } = useSelector(s => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();

  const [openMenu, setOpenMenu] = useState(null); // null | 'profile' | 'mobile'
  const [menuPath, setMenuPath] = useState(location.pathname);
  const [scrolled, setScrolled] = useState(false);

  const profileOpen = openMenu === 'profile';
  const mobileOpen = openMenu === 'mobile';

  // Reset open menus cleanly when navigating to a different route
  if (menuPath !== location.pathname) {
    setMenuPath(location.pathname);
    if (openMenu !== null) {
      setOpenMenu(null);
    }
  }

  const profileRef = useRef(null);
  const profileButtonRef = useRef(null);
  const mobileButtonRef = useRef(null);

  const isApplePlatform = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
    return /mac|iphone|ipad|ipod/i.test(platform);
  }, []);

  const shortcutLabel = isApplePlatform ? '⌘K' : 'Ctrl K';
  const shortcutTitle = isApplePlatform ? 'Quick search (⌘K)' : 'Quick search (Ctrl+K)';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Outside click and Escape key handling
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (profileOpen) {
          setOpenMenu(null);
          profileButtonRef.current?.focus();
        }
        if (mobileOpen) {
          setOpenMenu(null);
          mobileButtonRef.current?.focus();
        }
      }
    };
    if (profileOpen) document.addEventListener('mousedown', handleClickOutside);
    if (profileOpen || mobileOpen) document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen, mobileOpen]);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    setOpenMenu(null);
    navigate('/');
  };

  const openSearch = () => {
    setOpenMenu(null);
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  };

  const isAdmin = user?.role === 'admin';
  const roleLabel = isAdmin ? 'Admin' : 'Guest';
  const adminRouteActive =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/host');
  const bookingsRouteActive =
    location.pathname === '/my-bookings' || location.pathname.startsWith('/bookings');
  const wishlistActive = location.pathname === '/wishlist';

  return (
    <header
      className={`sticky top-0 z-50 transition-[background-color,border-color,box-shadow] duration-200 border-b ${
        scrolled
          ? 'bg-[#fdfbf7]/96 dark:bg-[#161513]/95 backdrop-blur-xl border-[#1f1b16]/12 dark:border-[#efe9de]/12 shadow-[0_8px_28px_-16px_rgba(31,27,22,0.16)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.75)]'
          : 'bg-[#fdfbf7]/90 dark:bg-[#161513]/90 backdrop-blur-md border-[#1f1b16]/8 dark:border-[#efe9de]/8'
      }`}
    >
      <nav aria-label="Primary navigation" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16 xl:grid xl:grid-cols-[1fr_auto_1fr] xl:gap-4">
          {/* Left: Brand */}
          <div className="flex items-center justify-start shrink-0">
            <Link
              to="/"
              className="inline-flex items-center rounded-xl py-1 pr-2 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161513]"
            >
              <BrandMark />
            </Link>
          </div>

          {/* Center: Desktop Navigation Rail */}
          <div className="hidden lg:flex items-center justify-center">
            <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-[#efe9df]/65 dark:bg-[#1e1c19] border border-[#1f1b16]/8 dark:border-[#efe9de]/8">
              {NAV_LINKS.map(link => {
                const active = isPathActive(location.pathname, link.to, link.matchPrefix);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    aria-current={active ? 'page' : undefined}
                    className={`relative px-3.5 py-1.5 rounded-full text-[13.5px] font-medium whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'text-[#1f1b16] dark:text-[#efe9de]'
                        : 'text-[#5e554a] dark:text-[#a8a094] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
                    }`}
                  >
                    {active && (
                      <m.span
                        layoutId="desktop-nav-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-[#fdfbf7] dark:bg-[#2c2824] shadow-[0_1px_2px_rgba(31,27,22,0.08),0_0_0_1px_rgba(31,27,22,0.05)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.45),0_0_0_1px_rgba(239,233,222,0.08)] z-0"
                      />
                    )}
                    <span className="relative z-10">{link.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right: Unified Controls */}
          <div className="flex items-center justify-end gap-1.5 shrink-0">
            {/* Search Trigger: icon-only on phone & laptop, pill on sm/xl, shortcut hint at 1360px+ */}
            <button
              type="button"
              onClick={openSearch}
              title={shortcutTitle}
              aria-label={shortcutTitle}
              className="inline-flex items-center justify-center gap-2 h-9 w-9 sm:w-auto sm:px-3 lg:w-9 lg:px-0 xl:w-auto xl:px-3 min-[1360px]:pl-3 min-[1360px]:pr-2 rounded-full bg-[#efe9df]/65 dark:bg-[#1e1c19] hover:bg-[#efe9df] dark:hover:bg-[#2a2723] text-[#5e554a] dark:text-[#a8a094] hover:text-[#1f1b16] dark:hover:text-[#efe9de] text-[13px] font-medium border border-[#1f1b16]/8 dark:border-[#efe9de]/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FiSearch className="w-[15px] h-[15px] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline lg:hidden xl:inline">Search</span>
              <kbd className="hidden min-[1360px]:inline-flex items-center px-1.5 py-[3px] rounded-full bg-[#fdfbf7] dark:bg-[#141311] text-[11px] font-medium leading-none text-[#7b7266] dark:text-[#9c9285] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                {shortcutLabel}
              </kbd>
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#a8a094] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors cursor-pointer"
            >
              {isDark ? <FiSun className="w-[16px] h-[16px]" aria-hidden="true" /> : <FiMoon className="w-[16px] h-[16px]" aria-hidden="true" />}
            </button>

            {isAuthenticated ? (
              <>
                {/* Wishlist (hidden on narrow phones where it lives in the mobile menu) */}
                <Link
                  to="/wishlist"
                  title="Wishlist"
                  aria-label="Wishlist"
                  aria-current={wishlistActive ? 'page' : undefined}
                  className={`hidden sm:inline-flex items-center justify-center h-9 w-9 rounded-full transition-colors ${
                    wishlistActive
                      ? 'bg-primary-500/12 text-primary-600 dark:text-primary-400'
                      : 'hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#a8a094] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
                  }`}
                >
                  <FiHeart className={`w-[16px] h-[16px] ${wishlistActive ? 'fill-current' : ''}`} aria-hidden="true" />
                </Link>

                {/* Hairline divider */}
                <span className="hidden sm:block w-px h-4 mx-1 bg-[#1f1b16]/14 dark:bg-[#efe9de]/14" aria-hidden="true" />

                {/* Primary Role Action */}
                {isAdmin ? (
                  <Link
                    to="/admin/dashboard"
                    aria-current={adminRouteActive ? 'page' : undefined}
                    className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors ${
                      adminRouteActive
                        ? 'bg-primary-500 text-white border-primary-500 shadow-[0_2px_8px_-2px_rgba(224,46,79,0.45)]'
                        : 'bg-primary-500/[0.09] text-primary-600 dark:text-primary-400 border-primary-500/20 hover:bg-primary-500/[0.16] hover:border-primary-500/35'
                    }`}
                  >
                    <FiShield className="w-[14px] h-[14px] shrink-0" aria-hidden="true" />
                    <span>Admin Panel</span>
                  </Link>
                ) : (
                  <Link
                    to="/my-bookings"
                    aria-current={bookingsRouteActive ? 'page' : undefined}
                    className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors ${
                      bookingsRouteActive
                        ? 'bg-[#1f1b16] text-[#efe9de] dark:bg-[#efe9de] dark:text-[#161513] border-transparent'
                        : 'bg-[#efe9df]/65 dark:bg-[#1e1c19] text-[#352f28] dark:text-[#dfd8cc] border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df] dark:hover:bg-[#2a2723]'
                    }`}
                  >
                    <FiCalendar className="w-[14px] h-[14px] shrink-0" aria-hidden="true" />
                    <span>My Bookings</span>
                  </Link>
                )}

                {/* Account Menu Capsule */}
                <div className="relative" ref={profileRef}>
                  <button
                    ref={profileButtonRef}
                    type="button"
                    onClick={() => setOpenMenu(prev => (prev === 'profile' ? null : 'profile'))}
                    aria-label="Account menu"
                    aria-haspopup="menu"
                    aria-expanded={profileOpen}
                    className={`inline-flex items-center gap-1.5 h-9 pl-1 pr-2 rounded-full border transition-[background-color,border-color,box-shadow] duration-150 cursor-pointer ${
                      profileOpen
                        ? 'border-primary-500/40 dark:border-primary-400/40 bg-[#fdfbf7] dark:bg-[#25221e] ring-2 ring-primary-500/15'
                        : 'border-[#1f1b16]/12 dark:border-[#efe9de]/12 bg-[#fdfbf7] dark:bg-[#1e1c19] hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25 hover:shadow-soft'
                    }`}
                  >
                    <Avatar
                      src={user?.avatar}
                      name={user?.name || 'User'}
                      alt={user?.name || 'Account avatar'}
                      className="w-7 h-7 rounded-full object-cover ring-1 ring-[#1f1b16]/10 dark:ring-[#efe9de]/15"
                      textClassName="text-[11px] font-semibold tracking-tight"
                    />
                    <FiChevronDown
                      className={`w-3.5 h-3.5 text-[#7b7266] dark:text-[#9c9285] transition-transform duration-200 ${
                        profileOpen ? 'rotate-180 text-[#1f1b16] dark:text-[#efe9de]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {profileOpen && (
                      <m.div
                        role="menu"
                        aria-label="Account options"
                        initial={{ opacity: 0, y: -6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                        className="absolute right-0 mt-2.5 w-[280px] origin-top-right rounded-2xl overflow-hidden bg-[#fdfbf7] dark:bg-[#1b1917] border border-[#1f1b16]/12 dark:border-[#efe9de]/12 shadow-[0_18px_48px_-12px_rgba(31,27,22,0.2),0_2px_8px_rgba(31,27,22,0.06)] dark:shadow-[0_22px_56px_-12px_rgba(0,0,0,0.75),0_0_0_1px_rgba(239,233,222,0.06)] z-50 text-[#1f1b16] dark:text-[#efe9de]"
                      >
                        {/* Profile Header Card */}
                        <div className="px-4 py-3.5 bg-[#f4efe6]/75 dark:bg-[#23201c]/90 border-b border-[#1f1b16]/8 dark:border-[#efe9de]/8">
                          <div className="flex items-center gap-3">
                            <Avatar
                              src={user?.avatar}
                              name={user?.name || 'User'}
                              alt={user?.name || 'Account avatar'}
                              className="w-10 h-10 rounded-full object-cover ring-1 ring-[#1f1b16]/12 dark:ring-[#efe9de]/20 shrink-0"
                              fallbackClassName="dark:!bg-[#35302a]"
                              textClassName="text-xs font-semibold tracking-tight"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-display font-medium text-[14px] leading-snug text-[#1f1b16] dark:text-[#efe9de] truncate">
                                {user?.name || 'Account'}
                              </p>
                              <p className="text-[12px] leading-snug text-[#6c6358] dark:text-[#9c9285] truncate mt-0.5">
                                {user?.email}
                              </p>
                              <span
                                className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium leading-tight ${
                                  isAdmin
                                    ? 'bg-primary-500/12 text-primary-600 dark:text-primary-400 border border-primary-500/20'
                                    : 'bg-[#e7dfd3]/90 dark:bg-[#2f2b26] text-[#4e463d] dark:text-[#c7bfb2] border border-[#1f1b16]/8 dark:border-[#efe9de]/10'
                                }`}
                              >
                                {isAdmin && <FiShield className="w-2.5 h-2.5" aria-hidden="true" />}
                                {roleLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Admin Management Section */}
                        {isAdmin && (
                          <div className="p-1.5 border-b border-[#1f1b16]/8 dark:border-[#efe9de]/8">
                            <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-[#7b7266] dark:text-[#8d857a]">
                              Management
                            </p>
                            <MenuRow
                              to="/admin/dashboard"
                              icon={FiShield}
                              label="Admin Panel"
                              accent
                              active={location.pathname.startsWith('/admin')}
                              onClick={() => setOpenMenu(null)}
                            />
                            <MenuRow
                              to="/host/dashboard"
                              icon={FiHome}
                              label="Manage Stays & Payouts"
                              active={location.pathname.startsWith('/host')}
                              onClick={() => setOpenMenu(null)}
                            />
                          </div>
                        )}

                        {/* Account Section */}
                        <div className="p-1.5">
                          <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-[#7b7266] dark:text-[#8d857a]">
                            Account
                          </p>
                          {!isAdmin && (
                            <MenuRow
                              to="/my-bookings"
                              icon={FiCalendar}
                              label="My Bookings"
                              active={bookingsRouteActive}
                              onClick={() => setOpenMenu(null)}
                            />
                          )}
                          <MenuRow
                            to="/dashboard"
                            icon={FiLayout}
                            label="Overview"
                            active={location.pathname === '/dashboard'}
                            onClick={() => setOpenMenu(null)}
                          />
                          <MenuRow
                            to="/wishlist"
                            icon={FiHeart}
                            label="Wishlist"
                            active={wishlistActive}
                            onClick={() => setOpenMenu(null)}
                          />
                          <MenuRow
                            to="/profile"
                            icon={FiUser}
                            label="Profile & settings"
                            active={location.pathname === '/profile' || location.pathname === '/settings'}
                            onClick={() => setOpenMenu(null)}
                          />
                        </div>

                        {/* Logout Action */}
                        <div className="p-1.5 border-t border-[#1f1b16]/8 dark:border-[#efe9de]/8">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleLogout}
                            className="w-full group flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] font-medium text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors duration-150 cursor-pointer"
                          >
                            <span className="w-7 h-7 shrink-0 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
                              <FiLogOut className="w-[15px] h-[15px]" aria-hidden="true" />
                            </span>
                            <span>Logout</span>
                          </button>
                        </div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <>
                <span className="hidden sm:block w-px h-4 mx-1 bg-[#1f1b16]/14 dark:bg-[#efe9de]/14" aria-hidden="true" />
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center h-9 px-3.5 rounded-full text-[13.5px] font-medium text-[#4e463d] dark:text-[#c7bfb2] hover:text-[#1f1b16] dark:hover:text-[#efe9de] hover:bg-[#efe9df]/70 dark:hover:bg-[#262421] transition-colors whitespace-nowrap"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center h-9 px-4 rounded-full bg-primary-500 hover:bg-primary-600 text-white text-[13.5px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] transition-[background-color,transform] duration-150 active:scale-[0.98] whitespace-nowrap"
                >
                  Sign Up
                </Link>
              </>
            )}

            {/* Mobile Hamburger Button */}
            <button
              ref={mobileButtonRef}
              type="button"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#a8a094] hover:text-[#1f1b16] dark:hover:text-[#efe9de] transition-colors cursor-pointer"
              onClick={() => setOpenMenu(prev => (prev === 'mobile' ? null : 'mobile'))}
            >
              {mobileOpen ? <FiX className="w-[18px] h-[18px]" aria-hidden="true" /> : <FiMenu className="w-[18px] h-[18px]" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <m.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
              className="lg:hidden pb-3 pt-1"
            >
              <div className="flex flex-col gap-0.5 bg-[#f4efe6]/85 dark:bg-[#1c1a18] p-2 rounded-2xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10 shadow-large">
                {NAV_LINKS.map(link => {
                  const active = isPathActive(location.pathname, link.to, link.matchPrefix);
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setOpenMenu(null)}
                      className={`px-3 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'bg-[#fdfbf7] dark:bg-[#2b2723] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                          : 'text-[#5e554a] dark:text-[#a8a094] hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {link.label}
                    </Link>
                  );
                })}

                <div className="my-1 mx-2 border-t border-[#1f1b16]/8 dark:border-[#efe9de]/8" />

                <button
                  type="button"
                  onClick={openSearch}
                  className="w-full px-3 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#5e554a] dark:text-[#a8a094] cursor-pointer transition-colors text-left"
                >
                  <FiSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Quick search</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full px-3 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#5e554a] dark:text-[#a8a094] cursor-pointer transition-colors text-left"
                >
                  <span className="flex items-center gap-2.5">
                    {isDark ? <FiSun className="w-4 h-4 shrink-0" aria-hidden="true" /> : <FiMoon className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    <span>Appearance</span>
                  </span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#e9e1d5] dark:bg-[#2a2622] text-[#4e463d] dark:text-[#cfc7ba]">
                    {isDark ? 'Dark' : 'Light'}
                  </span>
                </button>

                {isAuthenticated ? (
                  <>
                    <div className="my-1 mx-2 border-t border-[#1f1b16]/8 dark:border-[#efe9de]/8" />
                    {isAdmin && (
                      <>
                        <Link
                          to="/admin/dashboard"
                          onClick={() => setOpenMenu(null)}
                          className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-primary-600 dark:text-primary-400 flex items-center gap-2.5"
                        >
                          <FiShield className="w-4 h-4 shrink-0" aria-hidden="true" /> Admin Panel
                        </Link>
                        <Link
                          to="/host/dashboard"
                          onClick={() => setOpenMenu(null)}
                          className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5"
                        >
                          <FiHome className="w-4 h-4 text-[#7b7266] shrink-0" aria-hidden="true" /> Manage Stays &amp; Payouts
                        </Link>
                      </>
                    )}
                    {!isAdmin && (
                      <Link
                        to="/my-bookings"
                        onClick={() => setOpenMenu(null)}
                        className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5"
                      >
                        <FiCalendar className="w-4 h-4 text-[#7b7266] shrink-0" aria-hidden="true" /> My Bookings
                      </Link>
                    )}
                    <Link
                      to="/dashboard"
                      onClick={() => setOpenMenu(null)}
                      className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5"
                    >
                      <FiLayout className="w-4 h-4 text-[#7b7266] shrink-0" aria-hidden="true" /> Overview
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setOpenMenu(null)}
                      className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5"
                    >
                      <FiHeart className="w-4 h-4 text-[#7b7266] shrink-0" aria-hidden="true" /> Wishlist
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setOpenMenu(null)}
                      className="px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-[#fdfbf7]/70 dark:hover:bg-[#26231f] text-[#1f1b16] dark:text-[#efe9de] flex items-center gap-2.5"
                    >
                      <FiUser className="w-4 h-4 text-[#7b7266] shrink-0" aria-hidden="true" /> Profile &amp; settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="px-3 py-2.5 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <FiLogOut className="w-4 h-4 shrink-0" aria-hidden="true" /> Logout
                    </button>
                  </>
                ) : (
                  <div className="pt-2 mt-1 border-t border-[#1f1b16]/8 dark:border-[#efe9de]/8 flex flex-col gap-2">
                    <Link
                      to="/login"
                      onClick={() => setOpenMenu(null)}
                      className="inline-flex items-center justify-center h-10 rounded-full border border-[#1f1b16]/12 dark:border-[#efe9de]/12 bg-[#fdfbf7] dark:bg-[#262421] text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]"
                    >
                      Login
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setOpenMenu(null)}
                      className="inline-flex items-center justify-center h-10 rounded-full bg-primary-500 hover:bg-primary-600 text-white text-sm font-medium"
                    >
                      Sign Up
                    </Link>
                  </div>
                )}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </nav>
    </header>
  );
};

export default Navbar;
