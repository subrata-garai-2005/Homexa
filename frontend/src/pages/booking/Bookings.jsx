import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMyBookings } from '../../store/slices/bookingSlice';
import BookingCard from '../../components/booking/BookingCard';
import { FiCalendar } from 'react-icons/fi';

const Bookings = () => {
  const dispatch = useDispatch();
  const { myBookings, loading } = useSelector(s => s.bookings);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    dispatch(fetchMyBookings());
  }, [dispatch]);

  const filtered = myBookings.filter(b => filter === 'all' || b.status === filter);

  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'rejected', label: 'Rejected' },
    { id: 'cancelled', label: 'Cancelled' }
  ];

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">My trips</h1>
          <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm">Manage your upcoming and past stays</p>
        </div>

        <div className="flex gap-1 mb-6 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <div key={i} className="card p-6"><div className="h-24 rounded-xl shimmer" /></div>)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="w-12 h-12 bg-[#efe9df] dark:bg-[#262421] rounded-xl flex items-center justify-center mx-auto mb-4 text-[#7b7266] dark:text-[#8a847a]">
              <FiCalendar className="w-6 h-6" />
            </div>
            <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">No {filter !== 'all' ? filter : ''} trips found</h3>
            <p className="text-[#5e554a] dark:text-[#aaa398] text-sm mt-1">When you book a stay, it will appear here</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(booking => <BookingCard key={booking._id} booking={booking} />)}
          </div>
        )}
      </div>
    </div>
  );
};

export default Bookings;
