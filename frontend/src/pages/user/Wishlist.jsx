import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import api from '../../api/axios';
import PropertyCard from '../../components/property/PropertyCard';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../utils/motion';
import { FiHeart } from 'react-icons/fi';

const Wishlist = () => {
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchWishlist = async () => {
      try {
        const res = await api.get('/auth/wishlist');
        const validItems = (res.data.wishlist || []).filter(item => item && item._id);
        setWishlist(validItems);
      } catch (err) {
        console.error('Failed to fetch wishlist:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchWishlist();
  }, []);

  const handleRemove = (propertyId) => {
    setWishlist(prev => prev.filter(p => p && p._id !== propertyId));
  };

  const validWishlist = wishlist.filter(p => p && p._id);

  if (loading) {
    return (
      <div className="min-h-screen py-20 text-center">
        <div className="w-7 h-7 border-2 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-[#5e554a] dark:text-[#aaa398] text-sm">Loading saved stays…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-medium flex items-center gap-2.5 text-[#1f1b16] dark:text-[#efe9de]">
            <FiHeart className="w-6 h-6 text-primary-500" /> Wishlist
          </h1>
          <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm tabular-nums">{validWishlist.length} saved stays</p>
        </div>

        {validWishlist.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="w-12 h-12 bg-[#efe9df] dark:bg-[#262421] rounded-xl flex items-center justify-center mx-auto mb-4 text-[#7b7266] dark:text-[#8a847a]">
              <FiHeart className="w-6 h-6" />
            </div>
            <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">No saved stays yet</h3>
            <p className="text-[#5e554a] dark:text-[#aaa398] text-sm mt-1 mb-5">
              Select the heart icon on any stay to save it here
            </p>
            <Link to="/properties" className="btn-primary inline-flex text-sm">Explore stays</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {validWishlist.map((property, i) => (
              <m.div
                key={property._id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={VIEWPORT_ONCE}
                transition={{ duration: 0.36, delay: (i % 4) * 0.04, ease: EASE_EDITORIAL }}
              >
                <PropertyCard property={property} onWishlistToggle={handleRemove} />
              </m.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Wishlist;
