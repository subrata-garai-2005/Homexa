import { useEffect, useState } from 'react';
import { FiWifiOff, FiWifi } from 'react-icons/fi';

const NetworkBanner = () => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setShowReconnected(false);
    };
    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnected(true);
      const timer = setTimeout(() => setShowReconnected(false), 3500);
      return () => clearTimeout(timer);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
        !isOnline
          ? 'bg-amber-600 text-white'
          : 'bg-emerald-600 text-white'
      }`}
    >
      {!isOnline ? (
        <>
          <FiWifiOff className="w-4 h-4 shrink-0" />
          <span>You are offline. Showing cached stays until your internet connection returns.</span>
        </>
      ) : (
        <>
          <FiWifi className="w-4 h-4 shrink-0" />
          <span>Back online! Connection restored.</span>
        </>
      )}
    </div>
  );
};

export default NetworkBanner;
