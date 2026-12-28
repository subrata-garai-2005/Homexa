import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m } from 'motion/react';
import { fetchMyBookings } from '../../store/slices/bookingSlice';
import { becomeHost } from '../../store/slices/authSlice';
import { toast } from '../../utils/toast';
import api from '../../api/axios';
import BookingCard from '../../components/booking/BookingCard';
import PropertyCard from '../../components/property/PropertyCard';
import { getAvatarDataUri, handleImageFallback } from '../../utils/media';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../utils/motion';
import { FiCalendar, FiHeart, FiHome, FiUser, FiArrowRight, FiShield, FiCheckCircle, FiPlusCircle } from 'react-icons/fi';

const UserDashboard = () => {
  const dispatch = useDispatch();
  const { user } = useSelector(s => s.auth);
  const { myBookings, loading } = useSelector(s => s.bookings);
  const [wishlist, setWishlist] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);

  const isAdmin = user?.role === 'admin';
  const isHost = Boolean(user?.isHost || user?.role === 'host' || isAdmin);
  const roleLabel = isAdmin ? 'Admin' : isHost ? (user?.hostVerified ? 'Verified Host' : 'Host') : 'Guest';

  const handleBecomeHost = async () => {
    setUpgrading(true);
    const result = await dispatch(becomeHost());
    if (becomeHost.fulfilled.match(result)) {
      toast.success('Host mode enabled! You can now list properties and manage payouts.');
    } else {
      toast.error(typeof result.payload === 'string' ? result.payload : 'Failed to enable host mode');
    }
    setUpgrading(false);
  };

  useEffect(() => {
    dispatch(fetchMyBookings());
    const loadWishlist = async () => {
      try {
        const res = await api.get('/auth/wishlist');
        setWishlist((res.data.wishlist || []).filter(item => item && item._id));
      } catch {
        setWishlist([]);
      } finally {
        setWishlistLoading(false);
      }
    };
    loadWishlist();
  }, [dispatch]);

  const upcomingCount = myBookings.filter(b => b.status === 'confirmed' || b.status === 'pending').length;
  const totalSpent = myBookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + (b.pricing?.totalAmount || 0), 0);

  const fallbackAvatar = getAvatarDataUri(user?.name);

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={user?.avatar || fallbackAvatar}
              onError={handleImageFallback(fallbackAvatar)}
              alt={user?.name || 'Account'}
              className="w-12 h-12 rounded-full object-cover border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
                  {isAdmin ? 'Admin overview' : isHost ? 'Host & guest overview' : 'Guest overview'}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#efe9df] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  {user?.hostVerified && !isAdmin && <FiCheckCircle className="w-3 h-3 text-emerald-500" />}
                  {roleLabel}
                </span>
              </div>
              <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">
                {user?.name} • {user?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link to="/properties" className="btn-primary text-sm inline-flex items-center gap-1.5">
              Browse stays <FiArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/profile" className="btn-secondary text-sm inline-flex items-center gap-1.5">
              <FiUser className="w-4 h-4" /> Profile &amp; settings
            </Link>
            {user?.role === 'admin' && (
              <Link to="/admin" className="btn-secondary text-sm inline-flex items-center gap-1.5">
                <FiShield className="w-4 h-4 text-primary-500" /> Admin
              </Link>
            )}
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total trips', value: myBookings.length, meta: 'All reservations' },
            { label: 'Upcoming & pending', value: upcomingCount, meta: 'Active itineraries' },
            { label: 'Saved stays', value: wishlist.length, meta: 'Wishlist items' },
            { label: 'Total spend', value: `₹${totalSpent.toLocaleString('en-IN')}`, meta: 'Confirmed bookings' }
          ].map(stat => (
            <div key={stat.label} className="card p-5">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{stat.label}</p>
              <p className="text-2xl font-medium mt-2 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{stat.value}</p>
              <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-1">{stat.meta}</p>
            </div>
          ))}
        </div>

        {/* Main activity grid */}
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
                Recent trips
              </h2>
              <Link to="/bookings" className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline">
                View all trips →
              </Link>
            </div>

            {loading ? (
              <div className="space-y-4">
                {[1, 2].map(i => <div key={i} className="card p-6"><div className="h-24 rounded-xl shimmer" /></div>)}
              </div>
            ) : myBookings.length === 0 ? (
              <div className="card p-10 text-center">
                <div className="w-11 h-11 rounded-xl bg-[#efe9df] dark:bg-[#262421] flex items-center justify-center mx-auto mb-3 text-[#7b7266] dark:text-[#8a847a]">
                  <FiCalendar className="w-5 h-5" />
                </div>
                <p className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">No trips booked yet</p>
                <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1 mb-5">
                  Your confirmed and pending stays will show up here.
                </p>
                <Link to="/properties" className="btn-primary inline-flex text-sm">Explore stays</Link>
              </div>
            ) : (
              <div className="space-y-4">
                {myBookings.slice(0, 3).map(booking => (
                  <BookingCard key={booking._id} booking={booking} />
                ))}
              </div>
            )}
          </div>

          {/* Quick links & Account summary */}
          <div className="lg:col-span-4 space-y-4">
            <h2 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Quick actions
            </h2>
            <div className="card p-5 space-y-2">
              <Link to="/bookings" className="flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors">
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">
                  <FiCalendar className="w-4 h-4 text-[#7b7266]" /> Manage reservations
                </span>
                <FiArrowRight className="w-4 h-4 text-[#7b7266]" />
              </Link>
              <Link to="/wishlist" className="flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors">
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">
                  <FiHeart className="w-4 h-4 text-[#7b7266]" /> Saved wishlist
                </span>
                <FiArrowRight className="w-4 h-4 text-[#7b7266]" />
              </Link>
              {isHost ? (
                <Link to="/host" className="flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors">
                  <span className="flex items-center gap-2.5 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">
                    <FiHome className="w-4 h-4 text-[#7b7266]" /> Host dashboard &amp; payouts
                  </span>
                  <FiArrowRight className="w-4 h-4 text-[#7b7266]" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleBecomeHost}
                  disabled={upgrading}
                  className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors text-left cursor-pointer disabled:opacity-50"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">
                    <FiPlusCircle className="w-4 h-4 text-primary-500" /> {upgrading ? 'Enabling host mode…' : 'Become a Host'}
                  </span>
                  <FiArrowRight className="w-4 h-4 text-[#7b7266]" />
                </button>
              )}
              {isAdmin && (
                <Link to="/admin" className="flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors">
                  <span className="flex items-center gap-2.5 text-sm font-medium text-primary-600 dark:text-primary-400">
                    <FiShield className="w-4 h-4" /> Admin panel
                  </span>
                  <FiArrowRight className="w-4 h-4 text-primary-500" />
                </Link>
              )}
              <Link to="/profile" className="flex items-center justify-between p-3 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors">
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">
                  <FiUser className="w-4 h-4 text-[#7b7266]" /> Update password &amp; details
                </span>
                <FiArrowRight className="w-4 h-4 text-[#7b7266]" />
              </Link>
            </div>
          </div>
        </div>

        {/* Saved Wishlist Preview */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Saved stays
            </h2>
            <Link to="/wishlist" className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline">
              Open wishlist →
            </Link>
          </div>

          {wishlistLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4].map(i => <div key={i} className="aspect-[20/19] rounded-xl shimmer" />)}
            </div>
          ) : wishlist.length === 0 ? (
            <div className="card p-6 text-sm text-[#5e554a] dark:text-[#aaa398]">
              No saved stays yet. Tap the heart button on any listing to bookmark it here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlist.slice(0, 4).map((p, i) => (
                <m.div
                  key={p._id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT_ONCE}
                  transition={{ duration: 0.36, delay: (i % 4) * 0.04, ease: EASE_EDITORIAL }}
                >
                  <PropertyCard property={p} />
                </m.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserDashboard;
