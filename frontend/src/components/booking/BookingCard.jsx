import { FiCalendar, FiMapPin, FiUsers } from 'react-icons/fi';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { extractImageUrl, getFallbackImageByKey, getListingImageAlt, handleImageFallback } from '../../utils/media';
import Avatar from '../ui/Avatar';

const formatSafeDate = (dateVal, pattern) => {
  const d = new Date(dateVal);
  return isNaN(d.getTime()) ? 'N/A' : format(d, pattern);
};

const BookingCard = ({ booking, isHost = false }) => {
  const property = booking.property;
  const status = booking.status || 'pending';
  const fallbackImg = getFallbackImageByKey(property?._id || property?.title);

  const statusColors = {
    pending: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    confirmed: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    rejected: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
    cancelled: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
    completed: 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] border-[#1f1b16]/10 dark:border-[#efe9de]/10'
  };

  const counterpartyName = isHost ? (booking.guest?.name || 'Guest') : (booking.host?.name || 'Host');
  const counterpartyAvatar = isHost ? booking.guest?.avatar : booking.host?.avatar;

  return (
    <div className="group card card-3d-lift hover:border-[#1f1b16]/20 dark:hover:border-[#efe9de]/20 transition-colors">
      <div className="flex flex-col md:flex-row">
        <div className="md:w-48 h-48 md:h-auto relative shrink-0 bg-[#efe9df] dark:bg-[#262421] overflow-hidden">
          <img
            src={extractImageUrl(property?.images?.[0], fallbackImg, { width: 600, quality: 76 })}
            onError={handleImageFallback(fallbackImg)}
            alt={getListingImageAlt(property, 0, 'booked stay')}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover img-3d-hover"
          />
          <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-medium capitalize border ${statusColors[status] || statusColors.pending}`}>
            {status}
          </span>
        </div>
        <div className="flex-1 p-5">
          <div className="flex justify-between items-start gap-4">
            <div>
              <Link to={`/properties/${property?._id}`} className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de] hover:text-primary-600 dark:hover:text-primary-400 transition-colors">
                {property?.title || 'Reserved Stay'}
              </Link>
              <p className="text-sm text-[#5e554a] dark:text-[#aaa398] flex items-center gap-1.5 mt-1">
                <FiMapPin className="w-3.5 h-3.5 shrink-0" /> {property?.location?.city || 'India'}
              </p>
            </div>
            <div className="text-right">
              <p className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                ₹{booking.pricing?.totalAmount?.toLocaleString('en-IN') || 0}
              </p>
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">
                {{
                  paid: 'Total paid',
                  pending: 'Payment pending',
                  failed: 'Payment failed',
                  refund_pending: 'Refund pending',
                  refunded: 'Refunded'
                }[booking.payment?.status] || 'Total amount'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4 text-sm">
            <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-3 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a] flex items-center gap-1.5">
                <FiCalendar className="w-3.5 h-3.5" /> Check-in
              </p>
              <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{formatSafeDate(booking.checkIn, 'MMM dd, yyyy')}</p>
            </div>
            <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-3 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a] flex items-center gap-1.5">
                <FiCalendar className="w-3.5 h-3.5" /> Check-out
              </p>
              <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{formatSafeDate(booking.checkOut, 'MMM dd, yyyy')}</p>
            </div>
            <div className="bg-[#f7f4ee] dark:bg-[#262421] rounded-lg p-3 border border-[#1f1b16]/10 dark:border-[#efe9de]/10 col-span-2 sm:col-span-1">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a] flex items-center gap-1.5">
                <FiUsers className="w-3.5 h-3.5" /> Guests
              </p>
              <p className="font-medium mt-1 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{booking.totalGuests} • {booking.pricing?.nights} nights</p>
            </div>
          </div>

          <div className="flex justify-between items-center mt-4 pt-4 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10">
            <div className="flex items-center gap-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
              <Avatar
                src={counterpartyAvatar}
                name={counterpartyName}
                alt={counterpartyName}
                className="w-7 h-7 rounded-full object-cover"
                textClassName="text-[11px] font-medium"
              />
              <span>
                {isHost ? 'Guest' : 'Host'}: <span className="font-medium text-[#1f1b16] dark:text-[#efe9de]">{counterpartyName}</span>
              </span>
            </div>
            <Link to={`/bookings/${booking._id}`} className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline">
              View details →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookingCard;
