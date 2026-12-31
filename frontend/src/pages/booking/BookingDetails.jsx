import { useEffect, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchBookingById, cancelBooking, updateBookingStatus } from '../../store/slices/bookingSlice';
import api from '../../api/axios';
import {
  loadRazorpayCheckout,
  formatRazorpayFailureMessage,
  buildRazorpayPrefill,
  isInternationalCardError
} from '../../utils/loadRazorpay';
import {
  FiMapPin,
  FiCheckCircle,
  FiArrowLeft,
  FiCreditCard
} from 'react-icons/fi';
import { format } from 'date-fns';
import { toast } from '../../utils/toast';
import { extractImageUrl, getFallbackImageByKey, getListingImageAlt, handleImageFallback } from '../../utils/media';
import Avatar from '../../components/ui/Avatar';
import TiltCard3D from '../../components/ui/TiltCard3D';

const formatSafeDate = (dateVal, pattern) => {
  const d = new Date(dateVal);
  return isNaN(d.getTime()) ? 'N/A' : format(d, pattern);
};

const PAYMENT_STATUS_META = {
  paid: { label: 'Paid', className: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' },
  pending: { label: 'Pending', className: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' },
  failed: { label: 'Failed', className: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300' },
  refund_pending: { label: 'Refund pending', className: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300' },
  refunded: { label: 'Refunded', className: 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]' }
};

const PAYOUT_STATUS_LABEL = {
  pending: 'Pending payout',
  processing: 'Processing',
  paid: 'Paid out',
  not_applicable: 'Not applicable'
};

const PENDING_EXPIRY_MS = 30 * 60 * 1000;

const BookingDetails = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isSuccess = searchParams.get('success');
  const dispatch = useDispatch();
  const { selectedBooking: booking, loading } = useSelector(s => s.bookings);
  const { user } = useSelector(s => s.auth);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [paying, setPaying] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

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
      toast.success(
        refundAmount > 0
          ? `Booking cancelled. Refund amount: ₹${refundAmount.toLocaleString('en-IN')}`
          : 'Booking cancelled.'
      );
    } else if (cancelBooking.rejected.match(result)) {
      toast.error(result.payload || 'Failed to cancel booking');
    }
    setCancelling(false);
  };

  const handleMarkCompleted = async () => {
    setCompleting(true);
    const result = await dispatch(updateBookingStatus({ id, status: 'completed' }));
    if (updateBookingStatus.fulfilled.match(result)) {
      toast.success('Booking marked as completed');
    } else if (updateBookingStatus.rejected.match(result)) {
      toast.error(result.payload || 'Failed to mark booking completed');
    }
    setCompleting(false);
  };

  const handleCompletePayment = async () => {
    if (!booking) return;
    setPaying(true);
    let razorpayHandedOff = false;
    try {
      const idempotencyKey = `retry_${booking._id}_${Date.now()}`;
      const orderRes = await api.post('/payments/create-order', {
        bookingId: booking._id,
        idempotencyKey
      });

      if (orderRes.data.mocked) {
        await api.post('/payments/verify', {
          razorpay_order_id: orderRes.data.order.id,
          razorpay_payment_id: `pay_mock_${Date.now()}`,
          razorpay_signature: 'mock_signature',
          bookingId: booking._id
        });
        toast.success('Payment verified and booking confirmed');
        dispatch(fetchBookingById(booking._id));
      } else {
        const checkoutKey = String(orderRes.data?.key || '').trim();
        const checkoutOrder = orderRes.data?.order;
        if (!checkoutKey || !checkoutOrder?.id || !checkoutOrder?.amount) {
          toast.error('Payment gateway returned an incomplete order. Please try again.');
          setPaying(false);
          return;
        }
        const loaded = await loadRazorpayCheckout();
        if (!loaded || !window.Razorpay) {
          toast.error('Payment gateway could not be loaded. Please check your internet connection.');
          setPaying(false);
          return;
        }
        const options = {
          key: checkoutKey,
          amount: checkoutOrder.amount,
          currency: checkoutOrder.currency || 'INR',
          name: 'Homexa',
          description: `Booking for ${booking.property?.title || 'Homexa Stay'}`,
          order_id: checkoutOrder.id,
          handler: async (response) => {
            setPaying(true);
            try {
              await api.post('/payments/verify', {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                bookingId: booking._id
              });
              toast.success('Payment verified and booking confirmed');
              dispatch(fetchBookingById(booking._id));
            } catch (err) {
              toast.error(err.response?.data?.message || 'Payment verification failed. Please contact support.');
            } finally {
              setPaying(false);
            }
          },
          prefill: buildRazorpayPrefill(user),
          theme: { color: '#FF385C' },
          modal: {
            ondismiss: () => {
              setPaying(false);
              toast.info('Payment window closed. You can retry before the booking expires.');
            }
          }
        };
        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', (response) => {
          toast.warning(formatRazorpayFailureMessage(response.error));
          api.post('/payments/failure', {
            bookingId: booking._id,
            razorpay_order_id: checkoutOrder.id,
            reason: response.error?.reason,
            description: response.error?.description
          }).then(() => {
            dispatch(fetchBookingById(booking._id));
          }).catch(() => {});
        });
        razorpayHandedOff = true;
        rzp.open();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to start payment right now');
    } finally {
      if (!razorpayHandedOff) setPaying(false);
    }
  };

  if (loading) return <div className="max-w-4xl mx-auto p-8"><div className="card p-8 h-96 shimmer" /></div>;
  if (!booking) return <div className="text-center py-20 text-gray-600 dark:text-gray-400">Booking not found</div>;

  const isHost = (booking.host?._id?.toString() || booking.host?.toString()) === user?._id?.toString();
  const isGuest = (booking.guest?._id?.toString() || booking.guest?.toString()) === user?._id?.toString();
  const isAdmin = user?.role === 'admin';
  const property = booking.property;
  const paymentStatus = booking.payment?.status || 'pending';
  const paymentMeta = PAYMENT_STATUS_META[paymentStatus] || PAYMENT_STATUS_META.pending;
  const isPendingExpired = booking.createdAt
    ? nowTs - new Date(booking.createdAt).getTime() > PENDING_EXPIRY_MS
    : false;
  const canPayNow =
    (isGuest || isAdmin) &&
    booking.status === 'pending' &&
    ['pending', 'failed'].includes(paymentStatus) &&
    !isPendingExpired;
  const canMarkCompleted = (isHost || isAdmin) && booking.status === 'confirmed';

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link to={isHost && !isGuest ? '/host' : '/bookings'} className="inline-flex items-center gap-2 text-sm font-medium text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] mb-6">
          <FiArrowLeft className="w-4 h-4" /> Back to {isHost && !isGuest ? 'host dashboard' : 'trips'}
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
                  booking.status === 'confirmed' || booking.status === 'completed'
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
                    src={extractImageUrl(property?.images?.[0], getFallbackImageByKey(property?._id || booking._id))}
                    onError={handleImageFallback(getFallbackImageByKey(property?._id || booking._id))}
                    alt={getListingImageAlt(property, 0, 'booking overview')}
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
                  <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{booking.totalGuests} guests</p>
                  <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">
                    {booking.guests?.adults} adults{booking.guests?.children ? `, ${booking.guests.children} children` : ''}
                  </p>
                </div>
              </div>
            </div>

            {/* General Booking details */}
            <div className="card p-6">
              <h3 className="font-medium text-[#1f1b16] dark:text-[#efe9de] mb-4">Booking &amp; payment details</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#5e554a] dark:text-[#aaa398]">Booking ID</span>
                  <span className="font-mono font-medium">{booking._id?.slice(-8).toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5e554a] dark:text-[#aaa398]">Booked on</span>
                  <span>{formatSafeDate(booking.createdAt, 'MMM dd, yyyy')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5e554a] dark:text-[#aaa398]">Nights</span>
                  <span>{booking.pricing?.nights}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5e554a] dark:text-[#aaa398]">Payment status</span>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${paymentMeta.className}`}>
                    {paymentMeta.label}
                  </span>
                </div>
                {booking.payment?.razorpayPaymentId && (
                  <div className="flex justify-between">
                    <span className="text-[#5e554a] dark:text-[#aaa398]">Payment ref</span>
                    <span className="font-mono text-xs">{booking.payment.razorpayPaymentId}</span>
                  </div>
                )}
                {(isHost || isAdmin) && booking.payment?.payoutStatus && (
                  <div className="flex justify-between">
                    <span className="text-[#5e554a] dark:text-[#aaa398]">Host payout</span>
                    <span className="font-medium text-xs">
                      {PAYOUT_STATUS_LABEL[booking.payment.payoutStatus] || booking.payment.payoutStatus}
                    </span>
                  </div>
                )}
                {booking.payment?.failureReason && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 space-y-1">
                    <p>Last payment issue: {booking.payment.failureReason}</p>
                    {isInternationalCardError(booking.payment.failureReason) && (
                      <p className="text-red-600/90 dark:text-red-300/90">
                        International cards require International Payments enabled on the merchant Razorpay account. Please retry using UPI, QR code, net banking, or an Indian debit/credit card.
                      </p>
                    )}
                  </div>
                )}
                {booking.cancellation?.refundAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#5e554a] dark:text-[#aaa398]">Refund amount</span>
                    <span className="font-medium tabular-nums">
                      ₹{Number(booking.payment?.refundAmount || booking.cancellation.refundAmount).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                {booking.payment?.refundId && (
                  <div className="flex justify-between">
                    <span className="text-[#5e554a] dark:text-[#aaa398]">Refund ref</span>
                    <span className="font-mono text-xs">{booking.payment.refundId}</span>
                  </div>
                )}
                {booking.specialRequests && (
                  <div>
                    <p className="text-[#5e554a] dark:text-[#aaa398]">Special requests</p>
                    <p className="mt-1 bg-[#f7f4ee] dark:bg-[#262421] p-3 rounded-xl text-[#1f1b16] dark:text-[#efe9de]">{booking.specialRequests}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="font-medium text-[#1f1b16] dark:text-[#efe9de] mb-4">Price breakdown</h3>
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
                <div className="border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 pt-3 flex justify-between font-medium text-base text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                  <span>Total</span>
                  <span>₹{booking.pricing?.totalAmount?.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-medium text-[#1f1b16] dark:text-[#efe9de] mb-3">{isHost && !isGuest ? 'Guest' : 'Host'} info</h3>
              <div className="flex gap-3">
                <Avatar
                  src={isHost && !isGuest ? booking.guest?.avatar : booking.host?.avatar}
                  name={(isHost && !isGuest ? booking.guest?.name : booking.host?.name) || (isHost && !isGuest ? 'Guest' : 'Host')}
                  alt={`${(isHost && !isGuest ? booking.guest?.name : booking.host?.name) || (isHost && !isGuest ? 'Guest' : 'Host')} avatar`}
                  className="w-12 h-12 rounded-full object-cover"
                  textClassName="text-sm font-medium"
                />
                <div>
                  <p className="font-medium">{isHost && !isGuest ? booking.guest?.name : booking.host?.name}</p>
                  <p className="text-sm text-[#5e554a] dark:text-[#aaa398]">{isHost && !isGuest ? booking.guest?.email : booking.host?.email}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {canPayNow && (
                <button
                  onClick={handleCompletePayment}
                  disabled={paying}
                  className="btn-primary w-full flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FiCreditCard className="w-4 h-4" />
                  {paying ? 'Opening checkout…' : paymentStatus === 'failed' ? 'Retry payment' : 'Complete payment'}
                </button>
              )}
              {booking.status === 'pending' && isPendingExpired && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                  This pending booking has exceeded the 30-minute payment window. Please create a new reservation from the property page.
                </p>
              )}
              {canMarkCompleted && (
                <button
                  onClick={handleMarkCompleted}
                  disabled={completing}
                  className="btn-primary w-full !bg-emerald-600 hover:!bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {completing ? 'Updating…' : 'Mark stay completed'}
                </button>
              )}
              {['pending', 'confirmed'].includes(booking.status) && (
                showCancelConfirm ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 p-4">
                    <p className="text-sm font-medium text-red-700 dark:text-red-400 mb-3">Cancel this booking? Refund policy will apply.</p>
                    <div className="flex gap-2">
                      <button onClick={handleCancel} disabled={cancelling} className="flex-1 btn-primary !bg-red-600 hover:!bg-red-700 !text-white text-sm py-2 cursor-pointer">
                        {cancelling ? 'Cancelling...' : 'Yes, cancel'}
                      </button>
                      <button onClick={() => setShowCancelConfirm(false)} className="flex-1 btn-secondary text-sm py-2 cursor-pointer">Keep booking</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleCancel}
                    disabled={cancelling}
                    className="btn-secondary w-full border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:hover:bg-red-950/30 cursor-pointer"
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
