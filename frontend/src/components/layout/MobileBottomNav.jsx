import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiSearch, FiHome, FiMap, FiHeart, FiUser } from 'react-icons/fi';

const MobileBottomNav = () => {
  const location = useLocation();
  const { isAuthenticated } = useSelector(s => s.auth);

  // Hide bottom nav on specific fullscreen pages if needed
  const isPropertyDetails = location.pathname.startsWith('/properties/') && location.pathname !== '/properties';
  if (isPropertyDetails) return null; // Let the sticky booking bar take bottom priority on property details!

  const navItems = [
    { to: '/', label: 'Explore', icon: FiSearch, matchExact: true },
    { to: '/properties', label: 'Stays', icon: FiHome },
    { to: '/map', label: 'Map', icon: FiMap },
    { to: isAuthenticated ? '/wishlist' : '/login?next=wishlist', target: isAuthenticated ? '/wishlist' : '/login', label: 'Wishlist', icon: FiHeart, activeOn: ['/wishlist'] },
    { to: isAuthenticated ? '/profile' : '/login', target: isAuthenticated ? '/profile' : '/login', label: isAuthenticated ? 'Profile' : 'Log in', icon: FiUser, activeOn: ['/profile', '/login', '/register'] },
  ];

  return (
    <nav aria-label="Mobile navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200/80 dark:border-gray-800 px-2 py-1 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] transition-colors">
      <div className="flex justify-around items-center h-14">
        {navItems.map((item) => {
          const isActive = item.activeOn
            ? item.activeOn.some(path => location.pathname === path || location.pathname.startsWith(`${path}/`))
            : item.matchExact
              ? location.pathname === item.to
              : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.label}
              to={item.target || item.to}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center flex-1 py-1.5 transition-colors relative ${
                isActive ? 'text-primary-600 dark:text-primary-400 font-semibold' : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              <span className="text-[10px] mt-1 tracking-tight leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
