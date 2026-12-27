import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m } from 'motion/react';
import { FiSearch, FiHome, FiMap, FiLayout, FiUser } from 'react-icons/fi';
import { SPRING_PILL } from '../../utils/motion';

const MobileBottomNav = () => {
  const location = useLocation();
  const { isAuthenticated } = useSelector(s => s.auth);

  const isPropertyDetails = location.pathname.startsWith('/properties/') && location.pathname !== '/properties';
  if (isPropertyDetails) return null;

  const navItems = [
    { to: '/', label: 'Explore', icon: FiSearch, matchExact: true },
    { to: '/properties', label: 'Stays', icon: FiHome },
    { to: '/map', label: 'Map', icon: FiMap },
    { to: isAuthenticated ? '/dashboard' : '/services', label: isAuthenticated ? 'Dashboard' : 'Services', icon: FiLayout, activeOn: ['/dashboard', '/services'] },
    { to: isAuthenticated ? '/profile' : '/login', label: isAuthenticated ? 'Profile' : 'Log in', icon: FiUser, activeOn: ['/profile', '/settings', '/login', '/register'] },
  ];

  return (
    <nav aria-label="Mobile navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#fdfbf7]/95 dark:bg-[#161513]/95 backdrop-blur-md border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 px-2 py-1 transition-colors">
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
              to={item.to}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center flex-1 py-1.5 transition-colors relative ${
                isActive ? 'text-primary-600 dark:text-primary-400 font-medium' : 'text-[#7b7266] dark:text-[#8a847a] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] mt-1 leading-none">{item.label}</span>
              {isActive && (
                <m.span
                  layoutId="mobile-nav-indicator"
                  transition={SPRING_PILL}
                  className="absolute -top-1 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-primary-500"
                />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
