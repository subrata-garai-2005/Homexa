import { Link, useNavigate } from 'react-router-dom';
import { FiHeart, FiStar, FiMapPin, FiChevronLeft, FiChevronRight, FiAward, FiZap } from 'react-icons/fi';
import { useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { m } from 'motion/react';
import { toggleWishlist } from '../../store/slices/authSlice';
import { toast } from '../../utils/toast';
import {
  extractImageUrl,
  getFallbackImageByKey,
  getListingImageAlt,
  handleImageFallback
} from '../../utils/media';
import { formatPropertyLocation } from '../../utils/seo';
import { SPRING_TACTILE } from '../../utils/motion';
import TiltCard3D from '../ui/TiltCard3D';

const MAX_SLIDES = 5;

const PropertyCard = ({ property, onWishlistToggle }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useSelector(s => s.auth);

  const fallbackImg = getFallbackImageByKey(property?._id || property?.title);
  const images = (property.images?.length ? property.images : [{ url: fallbackImg }])
    .slice(0, MAX_SLIDES)
    .map((img) => extractImageUrl(img, fallbackImg, { width: 800, quality: 78 }));

  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState({});
  const [visitedSlides, setVisitedSlides] = useState(() => ({ 0: true }));
  const touchX = useRef(null);

  const isPreviewStay = Boolean(
    property?.isPreview ||
    (property?._id && (String(property._id).startsWith('stay-') || String(property._id).startsWith('mock')))
  );

  const isWishlisted = Boolean(
    !isPreviewStay &&
    user?.wishlist?.some(item => (item?._id || item)?.toString() === property._id?.toString())
  );

  const stop = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const setSlideIndex = (updater) => {
    setIndex((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setVisitedSlides((v) => (v[next] ? v : { ...v, [next]: true }));
      return next;
    });
  };

  const go = (e, dir) => {
    stop(e);
    setSlideIndex(i => (i + dir + images.length) % images.length);
  };

  const handleWishlist = async (e) => {
    stop(e);
    if (isPreviewStay) {
      toast.info('Sample preview stays cannot be saved to your wishlist');
      return;
    }
    if (!isAuthenticated) {
      toast.info('Log in to save stays to your wishlist');
      navigate('/login');
      return;
    }
    const result = await dispatch(toggleWishlist(property._id));
    if (toggleWishlist.fulfilled.match(result)) {
      toast.success(isWishlisted ? 'Removed from wishlist' : 'Saved to wishlist', { duration: 2200 });
    } else if (toggleWishlist.rejected.match(result)) {
      toast.error(result.payload || 'Could not update wishlist');
    }
    onWishlistToggle?.(property._id);
  };

  const onTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    if (Math.abs(dx) > 40) setSlideIndex(i => (i + (dx < 0 ? 1 : -1) + images.length) % images.length);
    touchX.current = null;
  };

  const rating = Number(property.rating?.average) || 4.8;
  const reviewCount = property.rating?.count || 0;
  const isGuestFavourite = rating >= 4.8;
  const city = property.location?.city || 'India';

  return (
    <TiltCard3D maxTilt={3.8} glareOpacity={0.11} className="h-full">
    <Link to={`/properties/${property._id}`} className="group block h-full" id={`property-card-${property._id}`}>
      <div
        className="relative aspect-[20/19] rounded-xl overflow-hidden bg-[#efe9df] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Slides */}
        <div
          className="flex h-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {images.map((src, i) => {
            const shouldMountImage = i === index || Boolean(visitedSlides[i]);
            return (
              <div key={`${src}-${i}`} className="relative w-full h-full shrink-0">
                {!loaded[src] && <div className="absolute inset-0 shimmer" />}
                {shouldMountImage && (
                  <img
                    src={src}
                    alt={getListingImageAlt(property, i)}
                    className={`w-full h-full object-cover img-zoom transition-opacity duration-300 ${i === 0 || loaded[src] ? 'opacity-100' : 'opacity-0'}`}
                    onLoad={() => setLoaded((l) => ({ ...l, [src]: true }))}
                    onError={(e) => {
                      handleImageFallback(fallbackImg)(e);
                      setLoaded((l) => ({ ...l, [src]: true }));
                    }}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    decoding={i === 0 ? 'sync' : 'async'}
                    draggable={false}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-[#141311]/45 via-transparent to-[#141311]/10 pointer-events-none" />

        {/* Top labels */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-11">
          {isPreviewStay ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100/95 dark:bg-amber-950/90 text-[11px] font-medium text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700">
              Preview only
            </span>
          ) : isGuestFavourite ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 text-[11px] font-medium text-[#1f1b16] dark:text-[#efe9de] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <FiAward className="w-3 h-3 text-amber-600 dark:text-amber-400" /> Guest favourite
            </span>
          ) : (
            <span className="px-2 py-1 rounded-md bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 text-[11px] font-medium text-[#1f1b16] dark:text-[#efe9de] capitalize border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              {property.propertyType || 'Stay'}
            </span>
          )}
          {!isPreviewStay && property.instantBook && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#161513]/90 text-[#efe9de] text-[11px] font-medium">
              <FiZap className="w-3 h-3 text-amber-300" /> Instant
            </span>
          )}
        </div>

        {/* Wishlist toggle */}
        <m.button
          whileTap={{ scale: 0.86 }}
          transition={SPRING_TACTILE}
          onClick={handleWishlist}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          aria-pressed={isWishlisted}
          className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 flex items-center justify-center transition-colors duration-150 cursor-pointer border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
        >
          <m.span
            key={isWishlisted ? 'saved' : 'unsaved'}
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={SPRING_TACTILE}
            className="inline-flex"
          >
            <FiHeart
              className={`w-4 h-4 transition-colors duration-150 ${isWishlisted ? 'fill-primary-500 text-primary-500' : 'text-[#5e554a] dark:text-[#aaa398]'}`}
            />
          </m.span>
        </m.button>

        {/* Carousel arrows */}
        {images.length > 1 && (
          <>
            <button
              onClick={(e) => go(e, -1)}
              aria-label="Previous photo"
              className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity duration-150 cursor-pointer border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
            >
              <FiChevronLeft className="w-4 h-4 text-[#1f1b16] dark:text-[#efe9de]" />
            </button>
            <button
              onClick={(e) => go(e, 1)}
              aria-label="Next photo"
              className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity duration-150 cursor-pointer border border-[#1f1b16]/10 dark:border-[#efe9de]/10"
            >
              <FiChevronRight className="w-4 h-4 text-[#1f1b16] dark:text-[#efe9de]" />
            </button>
          </>
        )}

        {/* Bottom price + dots */}
        <div className="absolute bottom-3 left-3 right-3 flex justify-between items-end">
          <span className="px-2.5 py-1 rounded-md bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 text-xs font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
            ₹{property.price?.toLocaleString('en-IN')} <span className="text-[#7b7266] dark:text-[#8a847a]">/{property.priceUnit || 'night'}</span>
          </span>
          {images.length > 1 && (
            <div className="flex items-center gap-1 mb-1">
              {images.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full bg-white transition-[width,opacity] duration-200 ${i === index ? 'w-4 opacity-100' : 'w-1.5 opacity-60'}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium text-[15px] leading-tight line-clamp-1 text-[#1f1b16] dark:text-[#efe9de] group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
            {property.title}
          </h3>
          <span className="flex items-center gap-1 text-[13px] font-medium shrink-0 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
            <FiStar className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> {rating.toFixed(1)}
            {reviewCount > 0 && <span className="text-[#7b7266] dark:text-[#8a847a] font-normal">({reviewCount})</span>}
          </span>
        </div>
        <p className="flex items-center gap-1 text-[13px] text-[#5e554a] dark:text-[#aaa398] line-clamp-1">
          <FiMapPin className="w-3.5 h-3.5 shrink-0" /> {formatPropertyLocation(city, property.location?.state)}
        </p>
        <p className="text-[13px] text-[#7b7266] dark:text-[#8a847a] tabular-nums">
          {property.bedrooms} bed • {property.bathrooms} bath • {property.maxGuests} guests
        </p>
      </div>
    </Link>
    </TiltCard3D>
  );
};

export default PropertyCard;
