import { useEffect, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchBookingById, cancelBooking } from '../../store/slices/bookingSlice';
import { 
  FiMapPin, 
  FiCheckCircle, 
  FiArrowLeft
} from 'react-icons/fi';
import { format } from 'date-fns';
import { toast } from '../../utils/toast';
import { getAvatarDataUri, getFallbackImageByKey, handleImageFallback } from '../../utils/media';
import TiltCard3D from '../../components/ui/TiltCard3D';

const formatSafeDate = (dateVal, pattern) => {
  const d = new Date(dateVal);
  return isNaN(d.getTime()) ? 'N/A' : format(d, pattern);
};

const BookingDetails = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isSuccess = searchParams.get('success');
  const dispatch = useDispatch();
  const { selectedBooking: booking, loading } = useSelector(s => s.bookings);
  const { user } = useSelector(s => s.auth);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  useEffect(() => {
    if (id) {
      dispatch(fetchBookingById(id));
    }
  }, [id, dispatch]);

  const handleCancel = async () => {
    if (!showCancelConfirm) {
      setShowCancelConfirm(true);
      return;
    }
    setShowCancelConfirm(false);
    setCancelling(true);
    const result = await dispatch(cancelBooking(id));
    if (cancelBooking.fulfilled.match(result)) {
      const refundAmount = result.payload?.cancellation?.refundAmount || 0;
      toast.success(`Booking cancelled. Refund amount: ₹${refundAmount}`);
    } else if (cancelBooking.rejected.match(result)) {
      toast.error(result.payload || 'Failed to cancel booking');
    }
    setCancelling(false);
  };

  if (loading) return <div className="max-w-4xl mx-auto p-8"><div className="card p-8 h-96 shimmer" /></div>;
  if (!booking) return <div className="text-center py-20 text-gray-600 dark:text-gray-400">Booking not found</div>;

  // BUG FIX: MongoDB ObjectIds must be compared as strings, not object references
  const isHost = (booking.host?._id?.toString() || booking.host?.toString()) === user?._id?.toString();
  const property = booking.property;

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link to="/bookings" className="inline-flex items-center gap-2 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] mb-6">
          <FiArrowLeft className="w-4 h-4" /> Back to trips
        </Link>

        {isSuccess && booking.status === 'confirmed' && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-5 mb-6 flex gap-4">
            <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FiCheckCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-medium text-emerald-900 dark:text-emerald-300 text-base">Booking confirmed</h3>
              <p className="text-emerald-700 dark:text-emerald-400 text-sm mt-0.5">Your trip to {property?.title} is confirmed. Confirmation email sent to your inbox.</p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="card p-6">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">{property?.title}</h1>
                  <p className="flex items-center gap-1.5 text-[#5e554a] dark:text-[#aaa398] text-sm mt-1">
                    <FiMapPin className="w-4 h-4" /> {property?.location?.city}, {property?.location?.state}
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize border ${
                  booking.status === 'confirmed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : booking.status === 'pending'
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                }`}>
                  {booking.status || 'pending'}
                </span>
              </div>

              <TiltCard3D maxTilt={3.5} glareOpacity={0.12} roundedClass="rounded-xl" className="mb-6">
                <div className="group rounded-xl overflow-hidden h-64 bg-[#efe9df] dark:bg-[#262421]">
                  <img
                    src={(typeof property?.images?.[0] === 'string' ? property.images[0] : property?.images?.[0]?.url) || getFallbackImageByKey(property?._id || booking._id)}
                    onError={handleImageFallback(getFallbackImageByKey(property?._id || booking._id))}
                    alt={property?.title}
                    className="w-full h-full object-cover img-zoom"
                  />
                </div>
              </TiltCard3D>

              <div className="grid grid-cols-3 gap-4">
                <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-4 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] font-medium">Check-in</p>
                  <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{formatSafeDate(booking.checkIn, 'EEE, MMM dd, yyyy')}</p>
                  <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">3:00 PM</p>
                </div>
                <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-4 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] font-medium">Check-out</p>
                  <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{formatSafeDate(booking.checkOut, 'EEE, MMM dd, yyyy')}</p>
                  <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">11:00 AM</p>
                </div>
                <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-4 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] font-medium">Guests</p>
                  <p className="font-semibold mt-1 text-gray-900 dark:text-white">{booking.totalGuests} guests</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {booking.guests?.adults} adults{booking.guests?.children ? `, ${booking.guests.children} children` : ''}
                  </p>
                </div>
              </div>
            </div>

            {/* General Booking details */}
            <div className="card p-6">
              <h3 className="font-semibold mb-4">Booking details</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Booking ID</span>
                  <span className="font-mono font-medium">{booking._id?.slice(-8).toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Booked on</span>
                  <span>{formatSafeDate(booking.createdAt, 'MMM dd, yyyy')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Nights</span>
                  <span>{booking.pricing?.nights}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Payment</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    booking.payment?.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}>
                    {booking.payment?.status}
                  </span>
                </div>
                {booking.specialRequests && (
                  <div>
                    <p className="text-gray-600 dark:text-gray-400">Special requests</p>
                    <p className="mt-1 bg-gray-50 dark:bg-gray-800/60 p-3 rounded-xl text-gray-800 dark:text-gray-200">{booking.specialRequests}</p>
                  </div>
                )}
              </div>
            </div>


          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="font-semibold mb-4">Price breakdown</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span>₹{booking.pricing?.nightlyRate} x {booking.pricing?.nights} nights</span>
                  <span>₹{booking.pricing?.subtotal?.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cleaning fee</span>
                  <span>₹{booking.pricing?.cleaningFee?.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Service fee</span>
                  <span>₹{booking.pricing?.serviceFee?.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Taxes</span>
                  <span>₹{booking.pricing?.taxes?.toLocaleString('en-IN')}</span>
                </div>
                <div className="border-t border-gray-200 pt-3 flex justify-between font-bold text-base">
                  <span>Total</span>
                  <span>₹{booking.pricing?.totalAmount?.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold mb-3">{isHost ? 'Guest' : 'Host'} info</h3>
              <div className="flex gap-3">
                <img 
                  src={(isHost ? booking.guest?.avatar : booking.host?.avatar) || getAvatarDataUri((isHost ? booking.guest?.name : booking.host?.name) || (isHost ? 'Guest' : 'Host'))}
                  onError={handleImageFallback(getAvatarDataUri((isHost ? booking.guest?.name : booking.host?.name) || (isHost ? 'Guest' : 'Host')))}
                  alt="" 
                  className="w-12 h-12 rounded-full object-cover" 
                />
                <div>
                  <p className="font-medium">{isHost ? booking.guest?.name : booking.host?.name}</p>
                  <p className="text-sm text-gray-600">{isHost ? booking.guest?.email : booking.host?.email}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {['pending', 'confirmed'].includes(booking.status) && (
                showCancelConfirm ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 p-4">
                    <p className="text-sm font-medium text-red-700 dark:text-red-400 mb-3">Cancel this booking? Refund policy will apply.</p>
                    <div className="flex gap-2">
                      <button onClick={handleCancel} disabled={cancelling} className="flex-1 btn-primary !bg-red-600 hover:!bg-red-700 !text-white text-sm py-2">
                        {cancelling ? 'Cancelling...' : 'Yes, cancel'}
                      </button>
                      <button onClick={() => setShowCancelConfirm(false)} className="flex-1 btn-secondary text-sm py-2">Keep booking</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleCancel}
                    disabled={cancelling}
                    className="btn-secondary w-full border-red-200 text-red-600 hover:bg-red-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel booking'}
                  </button>
                )
              )}
              <Link to={`/properties/${property?._id}`} className="btn-secondary w-full text-center">
                View property
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookingDetails;
