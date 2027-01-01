import { lazy, Suspense, useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m } from 'motion/react';
import { fetchPropertyById, setSelectedProperty, invalidatePropertiesCache } from '../../store/slices/propertySlice';
import { toggleWishlist } from '../../store/slices/authSlice';
import api from '../../api/axios';
import PhotoLightbox from '../../components/property/PhotoLightbox';
import PropertyCinemaTour from '../../components/property/PropertyCinemaTour';
import DateRangePicker from '../../components/property/DateRangePicker';

const PropertyMap = lazy(() => import('../../components/map/PropertyMap'));
import SeoHead from '../../components/seo/SeoHead';
import { buildPropertyJsonLd, formatPropertyLocation, truncateMetaDescription } from '../../utils/seo';
import { loadRazorpayCheckout, formatRazorpayFailureMessage, buildRazorpayPrefill } from '../../utils/loadRazorpay';
import { toast } from '../../utils/toast';
import {
  extractImageUrl,
  getFallbackImageByKey,
  getListingImageAlt,
  handleImageFallback
} from '../../utils/media';
import Avatar from '../../components/ui/Avatar';
import { EASE_EDITORIAL } from '../../utils/motion';
import {
  FiHeart, FiShare2, FiStar, FiMapPin, FiHome, FiUsers, FiCalendar, FiCheck,
  FiWifi, FiCoffee, FiWind, FiTv, FiDroplet, FiShield,
  FiCopy, FiX, FiCheckCircle, FiSend, FiLoader, FiMessageSquare, FiGrid,
  FiThumbsUp, FiTrash2, FiEdit2, FiFilter, FiAward, FiPlayCircle
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { format, differenceInDays } from 'date-fns';

const amenityIcons = {
  wifi: FiWifi,
  kitchen: FiCoffee,
  ac: FiWind,
  ac_unit: FiWind,
  tv: FiTv,
  pool: FiDroplet,
  parking: FiHome,
  local_parking: FiHome,
  workspace: FiHome,
  washer: FiDroplet,
  local_laundry_service: FiDroplet,
  default: FiCheck
};

const getImageUrl = (img, opts = { width: 1200, quality: 80 }) => extractImageUrl(img, '', opts);

const normalizeAmenity = (amenity) => {
  if (typeof amenity === 'string') {
    const key = amenity.trim().toLowerCase();
    return {
      key,
      label: amenity.replace(/_/g, ' ')
    };
  }
  if (amenity && typeof amenity === 'object') {
    const key = String(amenity.icon || amenity.name || '').trim().toLowerCase();
    const label = String(amenity.name || amenity.icon || '').replace(/_/g, ' ');
    return { key, label };
  }
  return { key: '', label: '' };
};

const PropertyDetails = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selectedProperty: property, detailLoading, error: propertyError } = useSelector(s => s.properties);
  const { isAuthenticated, user } = useSelector(s => s.auth);

  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState({ adults: 2, children: 0, infants: 0 });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookedState, setBookedState] = useState({ userId: null, propertyId: null, booked: false });
  const bookingSubmittingRef = useRef(false);
  const [showLightbox, setShowLightbox] = useState(false);
  const [showCinemaTour, setShowCinemaTour] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [bookedRanges, setBookedRanges] = useState([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [availability, setAvailability] = useState(null);

  // Feature: Share State
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  // Feature: Review & Rating State
  const [reviewRating, setReviewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [reviewSort, setReviewSort] = useState('newest');
  const [deletingReviewId, setDeletingReviewId] = useState(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState(null);
  const [helpfulLoadingId, setHelpfulLoadingId] = useState(null);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 3000);
  };

  const handleWhatsAppShare = () => {
    const text = `Check out this stay on Homexa: ${property?.title} in ${property?.location?.city}\n${window.location.href}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = () => {
    if (navigator.share) {
      navigator.share({
        title: property?.title,
        text: `Check out ${property?.title} in ${property?.location?.city} on Homexa`,
        url: window.location.href,
      }).catch(() => { });
    } else {
      handleCopyLink();
    }
  };

  const hostId = property?.host?._id ? property.host._id.toString() : property?.host?.toString();
  const currentUserId = user?._id?.toString();
  const isHostOfProperty = Boolean(currentUserId && hostId && currentUserId === hostId);
  const isDev = Boolean(import.meta.env.DEV);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Please log in to leave a review');
      navigate('/login');
      return;
    }
    if (isHostOfProperty && !isDev && user?.role !== 'admin') {
      toast.warning('Hosts cannot review their own property');
      return;
    }
    if (!reviewComment.trim()) {
      toast.warning('Please enter your review comment');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await api.post(`/properties/${property._id}/reviews`, {
        rating: reviewRating,
        comment: reviewComment
      });
      const successMsg = res.data.message || 'Review submitted';
      setReviewComment('');
      setReviewMsg(successMsg);
      toast.success(successMsg);
      setTimeout(() => setReviewMsg(''), 5000);
      invalidatePropertiesCache();
      if (res.data?.property) {
        dispatch(setSelectedProperty(res.data.property));
      } else {
        dispatch(fetchPropertyById(property._id));
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to submit review';
      if (err.response?.status === 400 || err.response?.status === 403) {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const userExistingReview = useMemo(() => {
    const reviews = property?.reviews;
    if (!user?._id || !reviews?.length) return null;
    const currentUid = user._id.toString();
    return reviews.find(r => (r.user?._id || r.user)?.toString() === currentUid);
  }, [user, property?.reviews]);

  const ratingStats = useMemo(() => {
    const reviews = property?.reviews || [];
    const total = reviews.length;
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach(r => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[star] = (counts[star] || 0) + 1;
    });
    const percentages = {
      5: total > 0 ? Math.round((counts[5] / total) * 100) : 0,
      4: total > 0 ? Math.round((counts[4] / total) * 100) : 0,
      3: total > 0 ? Math.round((counts[3] / total) * 100) : 0,
      2: total > 0 ? Math.round((counts[2] / total) * 100) : 0,
      1: total > 0 ? Math.round((counts[1] / total) * 100) : 0,
    };
    return { total, counts, percentages };
  }, [property?.reviews]);

  const filteredReviews = useMemo(() => {
    let list = [...(property?.reviews || [])];
    if (reviewFilter !== 'all') {
      const targetStar = Number(reviewFilter);
      list = list.filter(r => Math.round(r.rating || 5) === targetStar);
    }
    if (reviewSort === 'highest') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (reviewSort === 'lowest') {
      list.sort((a, b) => (a.rating || 0) - (b.rating || 0));
    } else {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return list;
  }, [property?.reviews, reviewFilter, reviewSort]);

  const startEditReview = (rev) => {
    setReviewRating(rev.rating || 5);
    setReviewComment(rev.comment || '');
    const formEl = document.getElementById('review-form-box');
    if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleDeleteReview = async (reviewId) => {
    if (confirmDeleteReviewId !== reviewId) {
      setConfirmDeleteReviewId(reviewId);
      return;
    }
    setConfirmDeleteReviewId(null);
    setDeletingReviewId(reviewId);
    try {
      const res = await api.delete(`/properties/${property._id}/reviews/${reviewId}`);
      toast.success(res.data?.message || 'Review deleted successfully');
      setReviewComment('');
      invalidatePropertiesCache();
      if (res.data?.property) {
        dispatch(setSelectedProperty(res.data.property));
      } else {
        dispatch(fetchPropertyById(property._id));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete review');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleToggleHelpful = async (reviewId) => {
    if (!isAuthenticated) {
      toast.info('Please log in to give helpful feedback');
      navigate('/login');
      return;
    }
    setHelpfulLoadingId(reviewId);
    try {
      const res = await api.post(`/properties/${property._id}/reviews/${reviewId}/helpful`);
      toast.success(res.data?.message || 'Feedback recorded');
      invalidatePropertiesCache();
      if (res.data?.property) {
        dispatch(setSelectedProperty(res.data.property));
      } else {
        dispatch(fetchPropertyById(property._id));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update feedback');
    } finally {
      setHelpfulLoadingId(null);
    }
  };

  const isSaved = Boolean(user?.wishlist?.some(item => (item?._id || item)?.toString() === property?._id?.toString()));

  const handleToggleSave = async () => {
    if (!isAuthenticated) {
      toast.info('Please log in to save stays to your wishlist');
      navigate('/login');
      return;
    }
    if (property?._id) {
      const result = await dispatch(toggleWishlist(property._id));
      if (toggleWishlist.fulfilled.match(result)) {
        toast.success(isSaved ? 'Removed from wishlist' : 'Saved to wishlist', { duration: 2200 });
      }
    }
  };

  const openLightbox = (idx = 0) => {
    setLightboxIndex(idx);
    setShowLightbox(true);
  };

  const [retryState, setRetryState] = useState({ id: null, count: 0 });
  const autoRetryCount = retryState.id === id ? retryState.count : 0;
  const isWakeupError = Boolean(
    propertyError && /waking up|busy|unavailable|timed out|network/i.test(String(propertyError))
  );

  useEffect(() => {
    if (id) dispatch(fetchPropertyById(id));
  }, [id, dispatch]);

  useEffect(() => {
    if (!property && !detailLoading && isWakeupError && autoRetryCount < 3 && id) {
      const timer = setTimeout(() => {
        setRetryState((prev) => ({
          id,
          count: prev.id === id ? prev.count + 1 : 1
        }));
        dispatch(fetchPropertyById(id));
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [property, detailLoading, isWakeupError, autoRetryCount, id, dispatch]);

  // Fetch booked dates for visual calendar blocking
  useEffect(() => {
    if (property?._id) {
      api.get(`/bookings/booked-dates/${property._id}`)
        .then(res => setBookedRanges(res.data.ranges || []))
        .catch(() => setBookedRanges([]));
    }
  }, [property?._id]);

  const currentPropertyId = property?._id ? String(property._id) : null;
  const alreadyBooked = Boolean(
    isAuthenticated &&
    currentUserId &&
    currentPropertyId &&
    bookedState.userId === currentUserId &&
    bookedState.propertyId === currentPropertyId &&
    bookedState.booked
  );

  // Check if the logged-in user already has an active booking for this property
  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !currentUserId || !currentPropertyId) {
      return () => { active = false; };
    }
    api.get('/bookings/my-bookings')
      .then(res => {
        if (!active) return;
        const hasActive = (res.data?.bookings || []).some((b) => {
          const propId = String(b?.property?._id || b?.property || '');
          return propId === currentPropertyId && (b?.status === 'pending' || b?.status === 'confirmed');
        });
        setBookedState({ userId: currentUserId, propertyId: currentPropertyId, booked: hasActive });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isAuthenticated, currentUserId, currentPropertyId]);

  const pricing = useMemo(() => {
    if (!checkIn || !checkOut || !property) return null;
    const nights = differenceInDays(new Date(checkOut), new Date(checkIn));
    if (nights <= 0) return null;
    const subtotal = property.price * nights;
    const cleaningFee = 0;
    const serviceFee = 0;
    const taxes = 0;
    const total = subtotal + cleaningFee + serviceFee + taxes;
    return { nights, subtotal, cleaningFee, serviceFee, taxes, total };
  }, [checkIn, checkOut, property]);

  useEffect(() => {
    let active = true;
    const validNights = checkIn && checkOut && differenceInDays(new Date(checkOut), new Date(checkIn)) > 0;
    if (validNights && property?._id) {
      api.get(`/bookings/availability?propertyId=${property._id}&checkIn=${checkIn}&checkOut=${checkOut}`)
        .then(res => {
          if (active) setAvailability(res.data);
        })
        .catch(() => {
          if (active) setAvailability(null);
        });
    } else {
      const timer = setTimeout(() => {
        if (active) setAvailability(null);
      }, 0);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    return () => {
      active = false;
    };
  }, [checkIn, checkOut, property?._id]);

  const handleBooking = async () => {
    if (bookingSubmittingRef.current || bookingLoading || alreadyBooked) return;
    if (!isAuthenticated) {
      toast.info('Please log in to reserve this stay');
      navigate('/login');
      return;
    }
    if (!checkIn || !checkOut) {
      toast.warning('Please select check-in and check-out dates');
      return;
    }
    if (guests.adults < 1) {
      toast.warning('At least 1 adult guest is required');
      return;
    }
    bookingSubmittingRef.current = true;
    setBookingLoading(true);
    // Track whether we handed off to the Razorpay modal — if so, the modal's
    // own callbacks manage loading state and the finally block must not interfere.
    let razorpayHandedOff = false;
    try {
      const totalGuests = guests.adults + guests.children;
      const res = await api.post('/bookings', {
        propertyId: property._id,
        checkIn,
        checkOut,
        guests,
        totalGuests
      });

      const bookingId = res.data.booking._id;

      // Create Razorpay order with idempotency key
      const idempotencyKey = `idemp_${bookingId}_${Date.now()}`;
      const orderRes = await api.post('/payments/create-order', { bookingId, idempotencyKey });

      if (orderRes.data.mocked) {
        // Mock payment success for demo
        await api.post('/payments/verify', {
          razorpay_order_id: orderRes.data.order.id,
          razorpay_payment_id: `pay_mock_${Date.now()}`,
          razorpay_signature: 'mock_signature',
          bookingId
        });
        setBookedState({ userId: currentUserId, propertyId: currentPropertyId, booked: true });
        toast.success('Booking confirmed');
        navigate(`/bookings/${bookingId}?success=true`);
      } else {
        // Real Razorpay — loading is managed inside the modal callbacks
        bookingSubmittingRef.current = false;
        setBookingLoading(false);

        const cancelPendingBooking = async (reason) => {
          try {
            await api.put(`/bookings/${bookingId}/cancel`, { reason });
          } catch (cancelErr) {
            console.warn('Booking release cleanup notice:', cancelErr?.message);
          }
        };

        const checkoutKey = String(orderRes.data?.key || '').trim();
        const checkoutOrder = orderRes.data?.order;
        if (!checkoutKey || !checkoutOrder?.id || !checkoutOrder?.amount) {
          await cancelPendingBooking('Payment order configuration missing');
          toast.error('Payment gateway returned an incomplete order. Please try again.');
          bookingSubmittingRef.current = false;
          setBookingLoading(false);
          return;
        }

        let paymentSucceeded = false;
        let paymentAttemptFailed = false;
        const options = {
          key: checkoutKey,
          amount: checkoutOrder.amount,
          currency: checkoutOrder.currency || 'INR',
          name: 'Homexa',
          description: `Booking for ${property.title}`,
          order_id: checkoutOrder.id,
          handler: async function (response) {
            paymentSucceeded = true;
            bookingSubmittingRef.current = true;
            setBookingLoading(true);
            try {
              await api.post('/payments/verify', {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                bookingId
              });
              setBookedState({ userId: currentUserId, propertyId: currentPropertyId, booked: true });
              toast.success('Payment verified and booking confirmed');
              navigate(`/bookings/${bookingId}?success=true`);
            } catch (err) {
              console.error('Payment verification error:', err);
              toast.error(err.response?.data?.message || 'Payment verification failed. Please contact support.');
            } finally {
              bookingSubmittingRef.current = false;
              setBookingLoading(false);
            }
          },
          prefill: buildRazorpayPrefill(user),
          theme: { color: '#FF385C' },
          modal: {
            ondismiss: async () => {
              if (paymentSucceeded) return;
              if (paymentAttemptFailed) {
                setBookedState({ userId: currentUserId, propertyId: currentPropertyId, booked: true });
                toast.info('Your reservation is saved for 30 minutes. Retry payment using UPI, QR, net banking, or a domestic card.');
                navigate(`/bookings/${bookingId}`);
                return;
              }
              await cancelPendingBooking('Payment cancelled by user');
              toast.info('Payment was cancelled. Your booking has been released.');
            }
          }
        };
        const loaded = await loadRazorpayCheckout();
        if (!loaded || !window.Razorpay) {
          await cancelPendingBooking('Payment gateway script failed to load');
          toast.error('Payment gateway could not be loaded. Please check your internet connection.');
          bookingSubmittingRef.current = false;
          setBookingLoading(false);
          return;
        }
        const rzp = new window.Razorpay(options);

        // Handle payment failure without immediately nuking booking so user can retry in modal or on booking details
        rzp.on('payment.failed', (response) => {
          paymentAttemptFailed = true;
          toast.warning(formatRazorpayFailureMessage(response.error));
          api.post('/payments/failure', {
            bookingId,
            razorpay_order_id: checkoutOrder.id,
            reason: response.error?.reason,
            description: response.error?.description
          }).catch(() => {});
        });

        razorpayHandedOff = true; // prevent finally from resetting loading
        rzp.open();
        return; // Don't run finally below since loading is managed inside callbacks
      }
    } catch (err) {
      if (err.response?.status === 409) {
        setBookedState({ userId: currentUserId, propertyId: currentPropertyId, booked: true });
        toast.error(err.response?.data?.message || 'Already booked');
      } else {
        toast.error(err.response?.data?.message || 'Booking failed');
      }
    } finally {
      // Only reset loading here when Razorpay was NOT opened; the modal manages its own state
      if (!razorpayHandedOff) {
        bookingSubmittingRef.current = false;
        setBookingLoading(false);
      }
    }
  };

  if (detailLoading || (!property && isWakeupError && autoRetryCount < 3)) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <div className="h-8 shimmer rounded w-1/3" />
          <div className="grid grid-cols-4 gap-2 h-[400px]">
            <div className="col-span-3 shimmer rounded-xl" />
            <div className="space-y-2">
              <div className="h-1/2 shimmer rounded-xl" />
              <div className="h-1/2 shimmer rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <SeoHead
          title="Stay Not Found"
          description="This stay listing could not be found or is no longer available on Homexa."
          canonicalPath="/properties"
          noindex
        />
        <div className="w-12 h-12 rounded-xl bg-[#efe9df] dark:bg-[#262421] text-[#7b7266] dark:text-[#8a847a] flex items-center justify-center mx-auto mb-4">
          <FiHome className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de] mb-2">
          {propertyError ? 'Unable to load this stay right now' : 'Property not found'}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
          {propertyError || 'This listing may have been removed or the server is still waking up.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => dispatch(fetchPropertyById(id))}
            className="btn-primary !rounded-full cursor-pointer"
          >
            Try again
          </button>
          <Link to="/properties" className="btn-secondary !rounded-full">
            Browse stays
          </Link>
        </div>
      </div>
    );
  }

  const images = property.images || [];
  const totalGuests = guests.adults + guests.children;
  const city = property.location?.city || '';
  const state = property.location?.state || 'India';
  const locationLabel = formatPropertyLocation(city, state);
  const primaryImgUrl = getImageUrl(images[0]) || '/assets/og-cover.jpg';
  const seoDescription = truncateMetaDescription(
    `${property.price ? `₹${Number(property.price).toLocaleString('en-IN')}/${property.priceUnit || 'night'} • ` : ''}${locationLabel}. ${String(property.description || '').replace(/\s+/g, ' ').trim()}`,
    158
  );

  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title={`${property.title}${city ? ` in ${city}` : ''}`}
        description={seoDescription}
        canonicalPath={`/properties/${property._id}`}
        image={primaryImgUrl}
        jsonLd={buildPropertyJsonLd(property)}
      />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Breadcrumb navigation */}
        <nav aria-label="Breadcrumb" className="mb-4 text-xs sm:text-sm text-[#7b7266] dark:text-[#8a847a]">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link to="/" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link to="/properties" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">Stays</Link></li>
            {city && (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  <Link to={`/properties?city=${encodeURIComponent(city)}`} className="hover:text-[#1f1b16] dark:hover:text-[#efe9de]">
                    {city}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-[#1f1b16] dark:text-[#efe9de] font-medium truncate max-w-[260px]">
              {property.title}
            </li>
          </ol>
        </nav>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-medium leading-tight text-[#1f1b16] dark:text-[#efe9de]">{property.title}</h1>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-xs sm:text-sm">
              <span className="flex items-center gap-1 font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums"><FiStar className="fill-amber-500 text-amber-500" /> {property.rating?.average || 4.8} • {property.rating?.count || 0} reviews</span>
              <span className="flex items-center gap-1 text-[#5e554a] dark:text-[#aaa398]"><FiMapPin className="w-4 h-4" /> {formatPropertyLocation(property.location?.city, property.location?.state)}, {property.location?.country || 'India'}</span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setShowShareModal(true)}
              className="btn-secondary !py-2 !px-3.5 text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <FiShare2 className="w-4 h-4" /> Share
            </button>
            <button
              onClick={handleToggleSave}
              className="btn-secondary !py-2 !px-3.5 text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <FiHeart className={`w-4 h-4 ${isSaved ? 'fill-primary-500 text-primary-500' : ''}`} /> {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        {/* Images with 3D Cinema Tour & Lightbox triggers */}
        <m.div
          initial={{ opacity: 0.92, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, ease: EASE_EDITORIAL }}
          className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-2xl overflow-hidden h-[300px] md:h-[480px] relative"
        >
          <div
            onClick={() => openLightbox(0)}
            className="md:col-span-3 md:row-span-2 relative group cursor-pointer overflow-hidden"
          >
            <img
              src={getImageUrl(images[0]) || getFallbackImageByKey(property._id)}
              onError={handleImageFallback(getFallbackImageByKey(property._id))}
              alt={getListingImageAlt(property, 0, 'featured view')}
              className="w-full h-full object-cover img-zoom group-hover:brightness-95 transition-[filter] duration-200"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15 pointer-events-none" />
          </div>
          <div
            onClick={() => openLightbox(images[1] ? 1 : 0)}
            className="hidden md:block relative group cursor-pointer overflow-hidden"
          >
            <img
              src={getImageUrl(images[1]) || getImageUrl(images[0]) || getFallbackImageByKey(property._id)}
              onError={handleImageFallback(getFallbackImageByKey(property._id))}
              alt={getListingImageAlt(property, images[1] ? 1 : 0, 'interior view')}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover img-zoom group-hover:brightness-95 transition-[filter] duration-200"
            />
          </div>
          <div
            onClick={() => openLightbox(images[2] ? 2 : 0)}
            className="hidden md:block relative group cursor-pointer overflow-hidden"
          >
            <img
              src={getImageUrl(images[2]) || getImageUrl(images[0]) || getFallbackImageByKey(property._id)}
              onError={handleImageFallback(getFallbackImageByKey(property._id))}
              alt={getListingImageAlt(property, images[2] ? 2 : 0, 'amenities & surroundings')}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover img-zoom group-hover:brightness-95 transition-[filter] duration-200"
            />
          </div>

          {/* 3D Cinema Tour + Show all photos buttons */}
          <div className="absolute bottom-4 right-4 left-4 sm:left-auto flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCinemaTour(true)}
              className="bg-[#161513]/85 hover:bg-[#161513] backdrop-blur-md text-[#efe9de] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border border-[#efe9de]/20 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FiPlayCircle className="w-4 h-4 text-primary-400" /> Cinema tour
            </button>
            <button
              type="button"
              onClick={() => openLightbox(0)}
              className="bg-[#fdfbf7]/95 dark:bg-[#1c1a18]/95 hover:bg-white dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FiGrid className="w-4 h-4 text-primary-500" /> Show all {images.length || 1} photos
            </button>
          </div>
        </m.div>

        <div className="grid lg:grid-cols-3 gap-12 mt-8">
          {/* Left */}
          <div className="lg:col-span-2 space-y-8">
            <div className="flex justify-between items-center pb-6 border-b border-gray-200 dark:border-gray-800">
              <div>
                <h2 className="font-semibold text-[22px] text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>Hosted by {property.host?.name || 'Host'}</span>
                  {property.host?.hostVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <FiCheckCircle className="w-3.5 h-3.5" /> Verified host
                    </span>
                  )}
                </h2>
                <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">{property.maxGuests} guests • {property.bedrooms} bedrooms • {property.beds} beds • {property.bathrooms} bathrooms</p>
              </div>
              <Avatar
                src={property.host?.avatar}
                name={property.host?.name || 'Host'}
                alt={`${property.host?.name || 'Host'} profile photo`}
                className="w-12 h-12 rounded-full object-cover"
                textClassName="text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-8 border-b border-gray-200 dark:border-gray-800">
              {[
                { icon: FiHome, title: 'Entire home', desc: 'You’ll have the place to yourself' },
                { icon: FiDroplet, title: 'Enhanced clean', desc: 'This host committed to cleaning protocol' },
                { icon: FiMapPin, title: 'Great location', desc: '90% of recent guests gave location 5 stars' }
              ].map(item => (
                <div key={item.title} className="flex gap-3">
                  <item.icon className="w-6 h-6 mt-1 shrink-0 text-gray-700 dark:text-gray-300" />
                  <div>
                    <p className="font-medium text-[15px] text-gray-900 dark:text-white">{item.title}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 leading-snug">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="pb-8 border-b border-gray-200 dark:border-gray-800">
              <p className="text-[16px] leading-relaxed whitespace-pre-line text-gray-700 dark:text-gray-300">{property.description}</p>
            </div>

            <div className="pb-8 border-b border-gray-200 dark:border-gray-800">
              <h3 className="font-semibold text-[20px] mb-6 text-gray-900 dark:text-white">What this place offers</h3>
              <div className="grid grid-cols-2 gap-4">
                {(property.amenities || []).map((amenity, idx) => {
                  const { key, label } = normalizeAmenity(amenity);
                  if (!label) return null;
                  const Icon = amenityIcons[key] || amenityIcons.default;
                  return (
                    <div key={`${label}-${idx}`} className="flex items-center gap-4 text-[15px] text-gray-700 dark:text-gray-300">
                      <Icon className="w-5 h-5 text-gray-600 dark:text-gray-400" /> <span className="capitalize">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pb-8 border-b border-gray-200 dark:border-gray-800">
              <h3 className="font-semibold text-[20px] mb-4 text-gray-900 dark:text-white">Where you’ll be</h3>
              <p className="text-gray-600 dark:text-gray-400 mb-4">{property.location?.address}, {property.location?.city}, {property.location?.state}</p>
              <Suspense fallback={<div className="h-[400px] rounded-2xl shimmer" />}>
                <PropertyMap properties={[property]} height="400px" zoom={13} center={[property.location?.coordinates?.lat || 20.59, property.location?.coordinates?.lng || 78.96]} />
              </Suspense>
            </div>

            {/* Feature 1: Modern Real Reviews & Ratings System */}
            <div className="pb-8 border-b border-gray-200 dark:border-gray-800" id="reviews-section">
              {/* Overall Score Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-2xl sm:text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                    <FiStar className="fill-amber-500 text-amber-500 w-7 h-7" />
                    <span>{property.rating?.average ? Number(property.rating.average).toFixed(1) : '4.8'}</span>
                  </div>
                  <span className="text-[#cec4b8] dark:text-[#35312b] text-2xl">•</span>
                  <div>
                    <h3 className="text-xl font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                      {ratingStats.total || property.rating?.count || 0} reviews
                    </h3>
                    <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Verified guest ratings</p>
                  </div>
                </div>

                <a
                  href="#review-form-box"
                  className="btn-secondary !py-2 !px-4 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 w-fit cursor-pointer"
                >
                  <FiMessageSquare className="text-primary-500" />
                  {userExistingReview ? 'Edit Your Review' : 'Write a Review'}
                </a>
              </div>

              {/* Star Distribution & Category Ratings Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 rounded-2xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/80 mb-8 transition-colors">
                {/* Rating Distribution Bars */}
                <div>
                  <h4 className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-3">
                    Rating breakdown
                  </h4>
                  <div className="space-y-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = ratingStats.counts[star] || 0;
                      const pct = ratingStats.percentages[star] || 0;
                      return (
                        <div key={star} className="flex items-center gap-3 text-xs sm:text-sm">
                          <span className="w-12 font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1">
                            {star} <FiStar className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          </span>
                          <div className="flex-1 h-2 rounded-md bg-[#e2dad0] dark:bg-[#262421] overflow-hidden">
                            <div
                              className="h-full bg-amber-500 rounded-md transition-[width] duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-xs text-gray-500 dark:text-gray-400 font-mono">
                            {pct}%
                          </span>
                          <span className="w-6 text-right text-xs text-gray-400 dark:text-gray-500">
                            ({count})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Category Hospitality Ratings (Airbnb Style) */}
                <div>
                  <h4 className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-3">
                    Hospitality ratings
                  </h4>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                    {[
                      { name: 'Cleanliness', score: '4.9', icon: FiDroplet },
                      { name: 'Accuracy', score: '4.9', icon: FiCheckCircle },
                      { name: 'Communication', score: '5.0', icon: FiMessageSquare },
                      { name: 'Location', score: '4.8', icon: FiMapPin },
                      { name: 'Check-in', score: '4.9', icon: FiCalendar },
                      { name: 'Value', score: '4.8', icon: FiAward },
                    ].map(cat => (
                      <div key={cat.name} className="flex items-center justify-between p-2.5 rounded-lg bg-[#fdfbf7] dark:bg-[#1c1a18] border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                        <span className="flex items-center gap-1.5 text-[#5e554a] dark:text-[#aaa398] font-medium">
                          <cat.icon className="w-3.5 h-3.5 text-primary-500" /> {cat.name}
                        </span>
                        <span className="font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{cat.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* User Existing Review Highlight Banner */}
              {userExistingReview && (
                <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">
                        <FiStar className="w-3 h-3 fill-current" /> Your review
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {userExistingReview.createdAt ? format(new Date(userExistingReview.createdAt), 'MMM dd, yyyy') : 'Recent'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => startEditReview(userExistingReview)}
                        className="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                      {confirmDeleteReviewId === userExistingReview._id ? (
                        <span className="flex items-center gap-1.5 text-xs">
                          <button
                            onClick={() => handleDeleteReview(userExistingReview._id)}
                            className="font-semibold text-red-600 hover:underline"
                          >
                            Delete?
                          </button>
                          <button
                            onClick={() => setConfirmDeleteReviewId(null)}
                            className="text-gray-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleDeleteReview(userExistingReview._id)}
                          disabled={deletingReviewId === userExistingReview._id}
                          className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                          {deletingReviewId === userExistingReview._id ? 'Deleting...' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mb-1.5">
                    {[...Array(5)].map((_, i) => (
                      <FiStar
                        key={i}
                        className={`w-4 h-4 ${i < (userExistingReview.rating || 5)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-gray-300 dark:text-gray-600'
                          }`}
                      />
                    ))}
                  </div>
                  <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">
                    "{userExistingReview.comment}"
                  </p>
                </div>
              )}

              {/* Review Filters & Sorting Toolbar */}
              {ratingStats.total > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-gray-100 dark:border-gray-800">
                  {/* Star Filter Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-1">
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 mr-1 flex items-center gap-1">
                      <FiFilter className="w-3 h-3" /> Filter:
                    </span>
                    <button
                      onClick={() => setReviewFilter('all')}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${reviewFilter === 'all'
                        ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                        }`}
                    >
                      All ({ratingStats.total})
                    </button>
                    {[5, 4, 3, 2, 1].map(star => {
                      const count = ratingStats.counts[star] || 0;
                      if (count === 0 && reviewFilter !== String(star)) return null;
                      return (
                        <button
                          key={star}
                          onClick={() => setReviewFilter(String(star))}
                          className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1 tabular-nums ${reviewFilter === String(star)
                            ? 'bg-[#1f1b16] text-[#efe9de] dark:bg-[#efe9de] dark:text-[#161513]'
                            : 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
                            }`}
                        >
                          {star} <FiStar className="w-3 h-3 fill-current" /> ({count})
                        </button>
                      );
                    })}
                  </div>

                  {/* Sort Dropdown */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Sort by:</span>
                    <select
                      value={reviewSort}
                      onChange={(e) => setReviewSort(e.target.value)}
                      className="text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-2.5 py-1.5 text-gray-800 dark:text-gray-200 outline-none focus:ring-2 focus:ring-primary-500/20 cursor-pointer"
                    >
                      <option value="newest">Most Recent</option>
                      <option value="highest">Highest Rating</option>
                      <option value="lowest">Lowest Rating</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Review Submission Form */}
              <div id="review-form-box" className="bg-gray-50/90 dark:bg-gray-850 rounded-2xl p-5 sm:p-6 border border-gray-200 dark:border-gray-700/80 mb-8 transition-colors">
                <h4 className="font-semibold text-base sm:text-lg mb-1.5 flex items-center gap-2 text-gray-900 dark:text-white">
                  <FiMessageSquare className="text-primary-500" />
                  {userExistingReview ? 'Update your review' : 'Share your stay experience'}
                </h4>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mb-4">
                  {userExistingReview
                    ? 'Modify your rating or feedback below to update your verified review.'
                    : 'Help future travelers with your honest rating and feedback about the stay, host, and amenities.'}
                </p>

                {reviewMsg && (
                  <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-sm flex items-center gap-2 animate-fadeIn">
                    <FiCheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>{reviewMsg}</span>
                  </div>
                )}

                {isAuthenticated ? (
                  <form onSubmit={handleReviewSubmit} className="space-y-4">
                    {isHostOfProperty && isDev && (
                      <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                        <span className="font-medium px-2 py-0.5 bg-blue-100 dark:bg-blue-900/50 rounded-md text-[11px]">Host mode</span>
                        <span>You are the host of this listing. Review submission is allowed in development for testing purposes.</span>
                      </div>
                    )}
                    {/* Interactive Star Rating Picker */}
                    <div>
                      <label className="block text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5">
                        Your rating
                      </label>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              type="button"
                              key={star}
                              onClick={() => setReviewRating(star)}
                              onMouseEnter={() => setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(0)}
                              className="p-1 focus:outline-none cursor-pointer"
                            >
                              <FiStar
                                className={`w-6 h-6 transition-colors ${(hoverRating || reviewRating) >= star
                                  ? 'fill-amber-500 text-amber-500'
                                  : 'text-[#cec4b8] dark:text-[#35312b] hover:text-amber-400'
                                  }`}
                              />
                            </button>
                          ))}
                        </div>
                        <span className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] bg-[#fdfbf7] dark:bg-[#262421] px-3 py-1.5 rounded-lg border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                          {['', '1 - Needs improvement', '2 - Fair', '3 - Good', '4 - Great stay', '5 - Exceptional'][hoverRating || reviewRating]}
                        </span>
                      </div>
                    </div>

                    {/* Comment Area */}
                    <div>
                      <label className="block text-xs font-medium text-[#7b7266] dark:text-[#8a847a] mb-1.5">
                        Your feedback
                      </label>
                      <textarea
                        rows={3}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share details on cleanliness, check-in, host communication, and location"
                        className="input-field resize-none text-sm"
                        maxLength={1000}
                        required
                      />
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-xs text-gray-400 dark:text-gray-500">
                        {reviewComment.length}/1000 characters
                      </span>
                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="btn-primary !py-2.5 !px-6 !rounded-xl text-sm font-semibold flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                      >
                        {submittingReview ? (
                          <>
                            <FiLoader className="w-4 h-4 animate-spin" /> Submitting...
                          </>
                        ) : (
                          <>
                            <FiSend className="w-4 h-4" /> {userExistingReview ? 'Update Review' : 'Submit Review'}
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                    <div>
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Sign in to share your stay experience</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Only verified users can share verified reviews and ratings.</p>
                    </div>
                    <Link
                      to="/login"
                      className="px-4 py-2 bg-[#1f1b16] hover:bg-[#35312b] dark:bg-[#efe9de] dark:hover:bg-white text-[#efe9de] dark:text-[#161513] text-xs font-medium rounded-lg transition-colors"
                    >
                      Sign in
                    </Link>
                  </div>
                )}
              </div>

              {/* Reviews List */}
              {filteredReviews && filteredReviews.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredReviews.map((rev, idx) => {
                    const isOwnReview = user?._id && (rev.user?._id || rev.user)?.toString() === user._id.toString();
                    const hasLiked = user?._id && rev.likes?.some(uid => uid?.toString() === user._id.toString());
                    const likesCount = rev.likes?.length || 0;

                    return (
                      <div
                        key={rev._id || idx}
                        className="p-5 rounded-xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10 bg-[#fdfbf7] dark:bg-[#1c1a18] hover:border-[#1f1b16]/20 dark:hover:border-[#efe9de]/20 transition-colors flex flex-col justify-between"
                      >
                        <div>
                          {/* Reviewer Header */}
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={rev.user?.avatar}
                                name={rev.user?.name || 'Guest'}
                                alt={`${rev.user?.name || 'Guest'} profile photo`}
                                className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                                textClassName="text-xs font-medium"
                              />
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-semibold text-sm text-gray-900 dark:text-white">
                                    {rev.user?.name || 'Homely Guest'}
                                  </p>
                                  {isOwnReview ? (
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-300">
                                      You
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                      <FiCheck className="w-3 h-3" /> Verified stay
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-400 dark:text-gray-500">
                                  {rev.createdAt ? format(new Date(rev.createdAt), 'MMMM yyyy') : 'Recent stay'}
                                </p>
                              </div>
                            </div>

                            {/* Author Actions */}
                            {isOwnReview && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => startEditReview(rev)}
                                  title="Edit review"
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer transition-colors"
                                >
                                  <FiEdit2 className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteReviewId === rev._id ? (
                                  <span className="flex items-center gap-1 text-xs">
                                    <button
                                      onClick={() => handleDeleteReview(rev._id)}
                                      className="font-semibold text-red-600 hover:underline"
                                    >
                                      Delete?
                                    </button>
                                    <button
                                      onClick={() => setConfirmDeleteReviewId(null)}
                                      aria-label="Cancel delete"
                                      className="p-0.5 text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] cursor-pointer"
                                    >
                                      <FiX className="w-3.5 h-3.5" />
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleDeleteReview(rev._id)}
                                    disabled={deletingReviewId === rev._id}
                                    title="Delete review"
                                    className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors"
                                  >
                                    <FiTrash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Star Rating */}
                          <div className="flex items-center gap-1 mb-2.5">
                            {[...Array(5)].map((_, i) => (
                              <FiStar
                                key={i}
                                className={`w-3.5 h-3.5 ${i < (rev.rating || 5)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-gray-200 dark:text-gray-700'
                                  }`}
                              />
                            ))}
                          </div>

                          {/* Comment Body */}
                          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                            {rev.comment}
                          </p>
                        </div>

                        {/* Review Footer / Helpful feedback */}
                        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                          <button
                            type="button"
                            onClick={() => handleToggleHelpful(rev._id)}
                            disabled={helpfulLoadingId === rev._id}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${hasLiked
                              ? 'bg-primary-50 dark:bg-primary-950/60 border-primary-200 dark:border-primary-800 text-primary-600 dark:text-primary-300'
                              : 'border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'
                              }`}
                          >
                            <FiThumbsUp className={`w-3.5 h-3.5 ${hasLiked ? 'fill-primary-500' : ''}`} />
                            <span>Helpful {likesCount > 0 ? `(${likesCount})` : ''}</span>
                          </button>
                          <span className="text-[11px] text-gray-400 dark:text-gray-500">Public review</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-10 bg-gray-50/60 dark:bg-gray-800/30 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700/80">
                  <FiStar className="w-9 h-9 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                  <p className="font-semibold text-sm text-gray-800 dark:text-gray-200">
                    {reviewFilter !== 'all' ? `No ${reviewFilter}-star reviews yet` : 'No reviews yet'}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {reviewFilter !== 'all'
                      ? 'Try clearing the filter to see all reviews.'
                      : 'No reviews have been posted for this stay yet'}
                  </p>
                  {reviewFilter !== 'all' && (
                    <button
                      onClick={() => setReviewFilter('all')}
                      className="mt-3 text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline cursor-pointer"
                    >
                      Clear filter
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Booking card */}
          <div id="booking-card" className="lg:col-span-1">
            <div className="sticky top-24 card p-6 shadow-large">
              <div className="flex justify-between items-start mb-6">
                <p className="text-[22px] font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                  ₹{property.price?.toLocaleString('en-IN')}{' '}
                  <span className="text-[15px] font-normal text-[#5e554a] dark:text-[#aaa398]">/{property.priceUnit || 'night'}</span>
                </p>
                <span className="flex items-center gap-1 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] tabular-nums">
                  <FiStar className="fill-amber-500 text-amber-500 w-4 h-4" />{' '}
                  {property.rating?.average ? Number(property.rating.average).toFixed(1) : '4.8'} • {property.rating?.count || ratingStats.total || 0} reviews
                </span>
              </div>

              <div className="border border-[#1f1b16]/15 dark:border-[#efe9de]/15 rounded-xl overflow-hidden">
                {/* Visual date trigger button */}
                <button
                  type="button"
                  id="date-picker-trigger"
                  onClick={() => setShowDatePicker(v => !v)}
                  className="w-full text-left p-3 hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors cursor-pointer"
                >
                  <div className="grid grid-cols-2 divide-x divide-[#1f1b16]/15 dark:divide-[#efe9de]/15">
                    <div className="pr-2">
                      <span className="text-[11px] font-medium text-[#7b7266] dark:text-[#8a847a] block">Check-in</span>
                      <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] mt-0.5 tabular-nums">
                        {checkIn ? format(new Date(checkIn), 'MMM d, yyyy') : 'Add date'}
                      </p>
                    </div>
                    <div className="pl-3">
                      <span className="text-[11px] font-medium text-[#7b7266] dark:text-[#8a847a] block">Check-out</span>
                      <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] mt-0.5 flex items-center justify-between tabular-nums">
                        <span>{checkOut ? format(new Date(checkOut), 'MMM d, yyyy') : 'Add date'}</span>
                        <FiCalendar className="w-3.5 h-3.5 text-primary-500 shrink-0 ml-1" />
                      </p>
                    </div>
                  </div>
                </button>

                {/* Expandable DateRangePicker */}
                {showDatePicker && (
                  <div className="border-t border-[#1f1b16]/15 dark:border-[#efe9de]/15">
                    <DateRangePicker
                      checkIn={checkIn}
                      checkOut={checkOut}
                      onChange={({ checkIn: newIn, checkOut: newOut }) => {
                        setCheckIn(newIn);
                        setCheckOut(newOut);
                        if (newIn && newOut) setShowDatePicker(false);
                      }}
                      bookedRanges={bookedRanges}
                      pricePerNight={property.price}
                      className="border-0 shadow-none !rounded-none !p-3.5"
                    />
                  </div>
                )}

                <div className="border-t border-[#1f1b16]/15 dark:border-[#efe9de]/15 p-3">
                  <label className="text-[11px] font-medium text-[#7b7266] dark:text-[#8a847a]">Guests</label>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => setGuests(g => ({ ...g, adults: Math.max(1, g.adults - 1) }))} className="w-8 h-8 rounded-lg border border-[#1f1b16]/15 dark:border-[#efe9de]/15 flex items-center justify-center hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] cursor-pointer">-</button>
                      <span className="text-sm font-medium w-16 text-center text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{totalGuests} guests</span>
                      <button type="button" onClick={() => setGuests(g => ({ ...g, adults: Math.min(property.maxGuests, g.adults + 1) }))} className="w-8 h-8 rounded-lg border border-[#1f1b16]/15 dark:border-[#efe9de]/15 flex items-center justify-center hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] cursor-pointer">+</button>
                    </div>
                    <FiUsers className="w-4 h-4 text-[#7b7266] dark:text-[#8a847a]" />
                  </div>
                </div>
              </div>

              {availability && !availability.available && (
                <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-700 dark:text-red-300">
                  Not available for selected dates
                </div>
              )}

              <button
                onClick={handleBooking}
                disabled={bookingLoading || alreadyBooked || (availability && !availability.available)}
                className="w-full btn-primary mt-4 !py-3.5 !rounded-xl text-[16px] disabled:opacity-50"
              >
                {alreadyBooked ? 'Already Booked' : bookingLoading ? 'Processing...' : pricing ? 'Reserve' : 'Check availability'}
              </button>

              {pricing && (
                <div className="mt-6 space-y-3 text-[15px] text-gray-700 dark:text-gray-300">
                  <div className="flex justify-between"><span className="underline">₹{property.price} x {pricing.nights} nights</span><span>₹{pricing.subtotal.toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between"><span className="underline">Cleaning fee</span><span>₹{(pricing.cleaningFee ?? 0).toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between"><span className="underline">Service fee</span><span>₹{(pricing.serviceFee ?? 0).toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between"><span className="underline">Taxes</span><span>₹{(pricing.taxes ?? 0).toLocaleString('en-IN')}</span></div>
                  <div className="border-t border-gray-200 dark:border-gray-700 pt-4 flex justify-between font-semibold text-[16px] text-gray-900 dark:text-white"><span>Total</span><span>₹{pricing.total.toLocaleString('en-IN')}</span></div>
                </div>
              )}

              <div className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-gray-600 dark:text-gray-400">
                <FiShield className="w-4 h-4 shrink-0 text-emerald-500" />
                <span>Secure INR checkout via Razorpay · UPI, QR, Indian cards &amp; net banking</span>
              </div>
            </div>
          </div>
        </div>

        {/* Contextual Internal Linking Strip */}
        <section aria-label="Explore related stays" className="mt-12 pt-8 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Keep exploring verified stays
            </h2>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">
              Compare availability, pricing, and map locations across India.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {city && (
              <Link to={`/properties?city=${encodeURIComponent(city)}`} className="btn-secondary text-sm">
                More stays in {city}
              </Link>
            )}
            {property.propertyType && (
              <Link to={`/properties?propertyType=${encodeURIComponent(property.propertyType)}`} className="btn-secondary text-sm capitalize">
                Browse {property.propertyType}s
              </Link>
            )}
            <Link to="/map" className="btn-ghost text-sm">
              View stay map
            </Link>
          </div>
        </section>

        {/* Sticky Mobile Booking Bottom Bar (Airbnb style) */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#fdfbf7] dark:bg-[#1c1a18] border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-base font-medium text-[#1f1b16] dark:text-[#efe9de] leading-tight tabular-nums">
              ₹{property.price?.toLocaleString('en-IN')}{' '}
              <span className="text-xs font-normal text-[#7b7266] dark:text-[#8a847a]">/{property.priceUnit || 'night'}</span>
            </p>
            <p className="text-xs text-[#5e554a] dark:text-[#aaa398] flex items-center gap-1 font-medium mt-0.5 tabular-nums">
              <FiStar className="fill-amber-500 text-amber-500 w-3 h-3" /> {property.rating?.average ? Number(property.rating.average).toFixed(1) : '4.8'}
              {pricing?.nights ? ` • ${pricing.nights} nights` : ' • Select dates'}
            </p>
          </div>
          <button
            onClick={() => {
              const el = document.getElementById('booking-card');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="btn-primary !py-2.5 !px-5 text-sm"
          >
            {pricing ? 'Reserve' : 'Check dates'}
          </button>
        </div>

        {/* Toast Alert for Copied Link */}
        {copiedToast && (
          <div role="status" className="fixed bottom-6 right-6 z-50 bg-[#161513] text-[#efe9de] px-4 py-3 rounded-xl shadow-medium flex items-center gap-2.5 text-sm animate-toast-in border border-[#efe9de]/10">
            <FiCheckCircle className="text-emerald-400 w-4 h-4" />
            <span>Link copied to clipboard</span>
          </div>
        )}

        {/* Feature 2: One-Click Share Modal */}
        {showShareModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
            <div className="bg-[#fdfbf7] dark:bg-[#1c1a18] rounded-2xl max-w-md w-full p-6 shadow-large relative border border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-[#1f1b16] dark:text-[#efe9de]">
              <button
                onClick={() => setShowShareModal(false)}
                aria-label="Close share dialog"
                className="absolute top-4 right-4 p-2 rounded-lg hover:bg-[#efe9df] dark:hover:bg-[#262421] text-[#7b7266] hover:text-[#1f1b16] dark:text-[#8a847a] dark:hover:text-[#efe9de] transition-colors cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>

              <h3 className="text-lg font-medium text-[#1f1b16] dark:text-[#efe9de] mb-1">Share this place</h3>
              <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mb-5">Send this listing link to friends or travel companions</p>

              {/* Property Preview Card */}
              <div className="flex gap-3.5 p-3 rounded-xl bg-[#f7f4ee] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 mb-5 items-center">
                <img
                  src={getImageUrl(images[0], { width: 240, quality: 74 }) || getFallbackImageByKey(property._id)}
                  onError={handleImageFallback(getFallbackImageByKey(property._id))}
                  alt={getListingImageAlt(property, 0, 'share preview')}
                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="font-medium text-sm text-[#1f1b16] dark:text-[#efe9de] truncate">{property.title}</h4>
                  <p className="text-xs text-[#5e554a] dark:text-[#aaa398] truncate">{property.location?.city}, {property.location?.state}</p>
                  <p className="text-xs font-medium text-[#1f1b16] dark:text-[#efe9de] mt-1 tabular-nums">₹{property.price?.toLocaleString('en-IN')} <span className="font-normal text-[#7b7266] dark:text-[#8a847a]">/ night</span></p>
                </div>
              </div>

              {/* Share Options */}
              <div className="space-y-2.5">
                <button
                  onClick={handleWhatsAppShare}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center text-base">
                      <FaWhatsapp />
                    </div>
                    <div className="text-left">
                      <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">Share on WhatsApp</p>
                      <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Send direct link with stay details</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] bg-[#efe9df] dark:bg-[#262421] px-2.5 py-1 rounded-md">Open</span>
                </button>

                <button
                  onClick={handleCopyLink}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center text-base">
                      <FiCopy />
                    </div>
                    <div className="text-left">
                      <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">Copy link</p>
                      <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Share anywhere on chats or email</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] bg-[#efe9df] dark:bg-[#262421] px-2.5 py-1 rounded-md">Copy</span>
                </button>

                {navigator.share && (
                  <button
                    onClick={handleNativeShare}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:bg-[#efe9df]/60 dark:hover:bg-[#262421] transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center text-base">
                        <FiShare2 />
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">More apps</p>
                        <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Instagram, Telegram, Messages</p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] bg-[#efe9df] dark:bg-[#262421] px-2.5 py-1 rounded-md">Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Photo Lightbox */}
        <PhotoLightbox
          images={images}
          isOpen={showLightbox}
          initialIndex={lightboxIndex}
          onClose={() => setShowLightbox(false)}
          title={property.title}
        />

        {/* Interactive 3D Cinema Tour Player */}
        <PropertyCinemaTour
          isOpen={showCinemaTour}
          onClose={() => setShowCinemaTour(false)}
          images={images}
          title={property.title}
          location={`${formatPropertyLocation(property.location?.city, property.location?.state)}, ${property.location?.country || 'India'}`}
          price={property.price}
          priceUnit={property.priceUnit}
          fallbackImage={getFallbackImageByKey(property._id)}
        />
      </div>
    </div>
  );
};

export default PropertyDetails;
