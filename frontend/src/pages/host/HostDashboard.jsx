import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchHostProperties, deleteProperty } from '../../store/slices/propertySlice';
import { fetchHostBookings } from '../../store/slices/bookingSlice';
import { toast } from '../../utils/toast';
import { getFallbackImageByKey, handleImageFallback } from '../../utils/media';
import TiltCard3D from '../../components/ui/TiltCard3D';
import { FiPlus, FiEdit2, FiTrash2, FiEye, FiHome, FiCheck, FiX } from 'react-icons/fi';

const HostDashboard = () => {
  const dispatch = useDispatch();
  const { hostProperties } = useSelector(s => s.properties);
  const { hostBookings } = useSelector(s => s.bookings);
  const [activeTab, setActiveTab] = useState('properties');
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    dispatch(fetchHostProperties());
    dispatch(fetchHostBookings());
  }, [dispatch]);

  const handleDelete = async (id) => {
    if (deletingId !== id) {
      setDeletingId(id);
      return;
    }
    setDeletingId(null);
    const result = await dispatch(deleteProperty(id));
    if (deleteProperty.fulfilled.match(result)) {
      toast.success('Property deleted');
    } else if (deleteProperty.rejected.match(result)) {
      toast.error(result.payload || 'Failed to delete property');
    }
  };

  const totalEarnings = hostBookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + (b.pricing?.totalAmount || 0), 0);
  const pendingBookings = hostBookings.filter(b => b.status === 'pending').length;

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Host dashboard</h1>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm">Manage your listings, reservations, and payouts</p>
          </div>
          <Link to="/host/new" className="btn-primary inline-flex items-center gap-2 text-sm">
            <FiPlus className="w-4 h-4" /> List new property
          </Link>
        </div>

        {/* Stat cards — clean numbers only, no colored icon tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total properties', value: hostProperties.length, meta: 'Active & paused' },
            { label: 'Total bookings', value: hostBookings.length, meta: 'All reservations' },
            { label: 'Pending requests', value: pendingBookings, meta: 'Awaiting confirmation' },
            { label: 'Confirmed earnings', value: `₹${totalEarnings.toLocaleString('en-IN')}`, meta: 'Gross booking value' }
          ].map(stat => (
            <div key={stat.label} className="card p-5">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{stat.label}</p>
              <p className="text-2xl font-medium mt-2 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{stat.value}</p>
              <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-1">{stat.meta}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {[
            { id: 'properties', label: `Properties (${hostProperties.length})` },
            { id: 'bookings', label: `Bookings (${hostBookings.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#fdfbf7] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] shadow-soft'
                  : 'text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'properties' ? (
          hostProperties.length === 0 ? (
            <div className="card p-12 text-center">
              <div className="w-12 h-12 bg-[#efe9df] dark:bg-[#262421] rounded-xl flex items-center justify-center mx-auto mb-4 text-[#7b7266] dark:text-[#8a847a]">
                <FiHome className="w-5 h-5" />
              </div>
              <h3 className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de]">No properties listed yet</h3>
              <p className="text-[#5e554a] dark:text-[#aaa398] text-sm mt-1 mb-6">Add your first stay to start accepting bookings</p>
              <Link to="/host/new" className="btn-primary inline-flex items-center gap-2 text-sm">
                <FiPlus className="w-4 h-4" /> Add property
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {hostProperties.map(property => {
                const fallbackImg = getFallbackImageByKey(property._id || property.title);
                const coverUrl = (typeof property.images?.[0] === 'string' ? property.images[0] : property.images?.[0]?.url) || fallbackImg;
                return (
                  <TiltCard3D key={property._id} maxTilt={3.2} glareOpacity={0.1} roundedClass="rounded-2xl" className="h-full">
                  <div className="group card h-full">
                    <div className="relative h-48 bg-[#efe9df] dark:bg-[#262421] overflow-hidden">
                      <img
                        src={coverUrl}
                        onError={handleImageFallback(fallbackImg)}
                        alt={property.title}
                        className="w-full h-full object-cover img-zoom"
                      />
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-medium ${property.isAvailable ? 'bg-[#161513]/90 text-[#efe9de]' : 'bg-[#efe9df]/95 text-[#5e554a]'}`}>
                        {property.isAvailable ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <div className="p-5">
                      <h3 className="font-medium line-clamp-1 text-[#1f1b16] dark:text-[#efe9de]">{property.title}</h3>
                      <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1 tabular-nums">
                        {property.location?.city} • ₹{property.price?.toLocaleString('en-IN')}/night
                      </p>
                      <div className="flex gap-2 mt-4">
                        <Link to={`/properties/${property._id}`} className="flex-1 btn-secondary !py-2 !px-3 text-sm flex items-center justify-center gap-1.5">
                          <FiEye className="w-4 h-4" /> View
                        </Link>
                        <Link to={`/host/edit/${property._id}`} className="flex-1 btn-secondary !py-2 !px-3 text-sm flex items-center justify-center gap-1.5">
                          <FiEdit2 className="w-4 h-4" /> Edit
                        </Link>
                        {deletingId === property._id ? (
                          <div className="flex gap-1">
                            <button onClick={() => handleDelete(property._id)} className="p-2 rounded-lg border border-red-500 bg-red-600 text-white cursor-pointer" title="Confirm delete">
                              <FiCheck className="w-4 h-4" />
                            </button>
                            <button onClick={() => setDeletingId(null)} className="p-2 rounded-lg border border-[#1f1b16]/15 dark:border-[#efe9de]/15 text-[#5e554a] dark:text-[#aaa398] cursor-pointer" title="Cancel">
                              <FiX className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => handleDelete(property._id)} className="p-2 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer" title="Delete property">
                            <FiTrash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  </TiltCard3D>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-4">
            {hostBookings.length === 0 ? (
              <div className="card p-12 text-center">
                <p className="text-[#5e554a] dark:text-[#aaa398] text-sm">No bookings yet. Reservations for your stays will appear here.</p>
              </div>
            ) : (
              hostBookings.map(booking => {
                const fallbackImg = getFallbackImageByKey(booking.property?._id || booking._id);
                return (
                  <div key={booking._id} className="group card card-3d-lift p-5 flex flex-col md:flex-row justify-between gap-4">
                    <div className="flex gap-4">
                      <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-[#efe9df] dark:bg-[#262421]">
                        <img
                          src={(typeof booking.property?.images?.[0] === 'string' ? booking.property.images[0] : booking.property?.images?.[0]?.url) || fallbackImg}
                          onError={handleImageFallback(fallbackImg)}
                          alt={booking.property?.title || 'Property'}
                          className="w-full h-full object-cover img-3d-hover"
                        />
                      </div>
                      <div>
                        <h4 className="font-medium text-[#1f1b16] dark:text-[#efe9de]">{booking.property?.title}</h4>
                        <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-0.5 tabular-nums">
                          Guest: {booking.guest?.name} • {booking.totalGuests} guests • {booking.pricing?.nights} nights
                        </p>
                        <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5 tabular-nums">
                          {new Date(booking.checkIn).toLocaleDateString()} → {new Date(booking.checkOut).toLocaleDateString()}
                        </p>
                        <span className="inline-flex mt-2 px-2 py-0.5 rounded text-xs font-medium capitalize bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]">
                          {booking.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end justify-between">
                      <p className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                        ₹{booking.pricing?.totalAmount?.toLocaleString('en-IN')}
                      </p>
                      <Link to={`/bookings/${booking._id}`} className="text-sm text-primary-600 dark:text-primary-400 hover:underline font-medium">
                        Manage →
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default HostDashboard;
