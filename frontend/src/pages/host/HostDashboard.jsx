import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchHostProperties, deleteProperty } from '../../store/slices/propertySlice';
import { fetchHostBookings, updateBookingStatus, respondToBooking } from '../../store/slices/bookingSlice';
import { setUser } from '../../store/slices/authSlice';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import { extractImageUrl, getFallbackImageByKey, getListingImageAlt, handleImageFallback } from '../../utils/media';
import TiltCard3D from '../../components/ui/TiltCard3D';
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiEye,
  FiHome,
  FiCheck,
  FiX,
  FiCheckCircle,
  FiClock,
  FiSave
} from 'react-icons/fi';

const PAYMENT_LABELS = {
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
  refund_pending: 'Refund pending',
  refunded: 'Refunded'
};

const PAYOUT_LABELS = {
  pending: 'Pending payout',
  processing: 'Processing',
  paid: 'Paid out',
  not_applicable: 'N/A'
};

const HostDashboard = () => {
  const dispatch = useDispatch();
  const { user } = useSelector(s => s.auth);
  const { hostProperties } = useSelector(s => s.properties);
  const { hostBookings } = useSelector(s => s.bookings);

  const [activeTab, setActiveTab] = useState('properties');
  const [deletingId, setDeletingId] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [respondingId, setRespondingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');

  const [payoutLoading, setPayoutLoading] = useState(false);
  const [payoutData, setPayoutData] = useState({ summary: {}, entries: [], hostVerified: false, payoutDetails: {} });
  const [payoutForm, setPayoutForm] = useState({
    method: user?.payoutDetails?.method || 'upi',
    upiId: user?.payoutDetails?.upiId || '',
    accountHolderName: user?.payoutDetails?.accountHolderName || '',
    bankName: user?.payoutDetails?.bankName || '',
    accountNumber: '',
    ifscCode: user?.payoutDetails?.ifscCode || ''
  });
  const [savingPayout, setSavingPayout] = useState(false);

  const loadPayouts = useCallback(async () => {
    setPayoutLoading(true);
    try {
      const res = await api.get('/payments/host-payouts');
      setPayoutData({
        summary: res.data.summary || {},
        entries: res.data.entries || [],
        hostVerified: Boolean(res.data.hostVerified),
        payoutDetails: res.data.payoutDetails || {}
      });
      const pd = res.data.payoutDetails || {};
      setPayoutForm(prev => ({
        ...prev,
        method: pd.method || prev.method || 'upi',
        upiId: pd.upiId || '',
        accountHolderName: pd.accountHolderName || '',
        bankName: pd.bankName || '',
        accountNumber: '',
        ifscCode: pd.ifscCode || ''
      }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load payouts');
    } finally {
      setPayoutLoading(false);
    }
  }, []);

  useEffect(() => {
    dispatch(fetchHostProperties());
    dispatch(fetchHostBookings());
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/payments/host-payouts');
        if (cancelled) return;
        setPayoutData({
          summary: res.data.summary || {},
          entries: res.data.entries || [],
          hostVerified: Boolean(res.data.hostVerified),
          payoutDetails: res.data.payoutDetails || {}
        });
        const pd = res.data.payoutDetails || {};
        setPayoutForm(prev => ({
          ...prev,
          method: pd.method || prev.method || 'upi',
          upiId: pd.upiId || '',
          accountHolderName: pd.accountHolderName || '',
          bankName: pd.bankName || '',
          accountNumber: '',
          ifscCode: pd.ifscCode || ''
        }));
      } catch (err) {
        if (!cancelled) {
          toast.error(err.response?.data?.message || 'Failed to load payouts');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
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

  const handleMarkCompleted = async (bookingId) => {
    setCompletingId(bookingId);
    const result = await dispatch(updateBookingStatus({ id: bookingId, status: 'completed' }));
    if (updateBookingStatus.fulfilled.match(result)) {
      toast.success('Booking marked completed');
      loadPayouts();
    } else if (updateBookingStatus.rejected.match(result)) {
      toast.error(result.payload || 'Could not update booking');
    }
    setCompletingId(null);
  };

  const handleRespondBooking = async (bookingId, action, note = '') => {
    setRespondingId(bookingId);
    const result = await dispatch(respondToBooking({ id: bookingId, action, note }));
    if (respondToBooking.fulfilled.match(result)) {
      toast.success(action === 'accept' ? 'Booking accepted' : 'Booking rejected');
      setRejectingId(null);
      setRejectNote('');
      loadPayouts();
    } else if (respondToBooking.rejected.match(result)) {
      toast.error(result.payload || 'Could not respond to booking');
    }
    setRespondingId(null);
  };

  const handleSavePayoutDetails = async (e) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      const payload = payoutForm.method === 'upi'
        ? {
            method: 'upi',
            upiId: payoutForm.upiId.trim(),
            accountHolderName: payoutForm.accountHolderName.trim()
          }
        : {
            method: 'bank',
            accountHolderName: payoutForm.accountHolderName.trim(),
            bankName: payoutForm.bankName.trim(),
            accountNumber: payoutForm.accountNumber.trim(),
            ifscCode: payoutForm.ifscCode.trim().toUpperCase()
          };

      const res = await api.put('/auth/payout-details', payload);
      if (res.data?.user) {
        dispatch(setUser(res.data.user));
        if (typeof localStorage !== 'undefined' && localStorage.getItem('homely_has_session') === '1') {
          localStorage.setItem('homely_user', JSON.stringify(res.data.user));
        }
      }
      toast.success('Payout details saved');
      setPayoutForm(prev => ({ ...prev, accountNumber: '' }));
      loadPayouts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save payout details');
    } finally {
      setSavingPayout(false);
    }
  };

  const totalEarnings = hostBookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + (b.pricing?.totalAmount || 0), 0);
  const pendingBookings = hostBookings.filter(b => b.status === 'pending').length;
  const isVerified = Boolean(payoutData.hostVerified || user?.hostVerified || user?.role === 'admin');
  const summary = payoutData.summary || {};
  const savedPayout = payoutData.payoutDetails || {};

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Host dashboard</h1>
              {isVerified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <FiCheckCircle className="w-3.5 h-3.5" /> Verified host
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <FiClock className="w-3.5 h-3.5" /> Verification pending
                </span>
              )}
            </div>
            <p className="text-[#5e554a] dark:text-[#aaa398] mt-1 text-sm">Manage your listings, incoming bookings, and payouts</p>
          </div>
          <Link to="/host/new" className="btn-primary inline-flex items-center gap-2 text-sm">
            <FiPlus className="w-4 h-4" /> List new property
          </Link>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total properties', value: hostProperties.length, meta: 'Active & paused' },
            { label: 'Total bookings', value: hostBookings.length, meta: 'All reservations' },
            { label: 'Pending requests', value: pendingBookings, meta: 'Awaiting payment' },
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
        <div className="flex flex-wrap gap-1 mb-6 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {[
            { id: 'properties', label: `Properties (${hostProperties.length})` },
            { id: 'bookings', label: `Bookings (${hostBookings.length})` },
            { id: 'payouts', label: 'Payouts' }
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
                const coverUrl = extractImageUrl(property.images?.[0], fallbackImg, { width: 600, quality: 76 });
                const approval = property.approvalStatus || 'approved';
                return (
                  <TiltCard3D key={property._id} maxTilt={3.2} glareOpacity={0.1} roundedClass="rounded-2xl" className="h-full">
                    <div className="group card h-full bg-white/85 dark:bg-[#1c1a18]/75 backdrop-blur-md">
                      <div className="relative h-48 bg-[#efe9df] dark:bg-[#262421] overflow-hidden">
                        <img
                          src={coverUrl}
                          onError={handleImageFallback(fallbackImg)}
                          alt={getListingImageAlt(property, 0, 'host listing')}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover img-zoom"
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${property.isAvailable ? 'bg-[#161513]/90 text-[#efe9de]' : 'bg-[#efe9df]/95 text-[#5e554a]'}`}>
                            {property.isAvailable ? 'Active' : 'Paused'}
                          </span>
                          <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                            approval === 'approved'
                              ? 'bg-emerald-600/90 text-white'
                              : approval === 'rejected'
                                ? 'bg-red-600/90 text-white'
                                : 'bg-amber-500/95 text-[#161513]'
                          }`}>
                            {approval === 'approved' ? 'Approved' : approval === 'rejected' ? 'Rejected' : 'Pending approval'}
                          </span>
                        </div>
                      </div>
                      <div className="p-5">
                        <h3 className="font-medium line-clamp-1 text-[#1f1b16] dark:text-[#efe9de]">{property.title}</h3>
                        <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1 tabular-nums">
                          {property.location?.city} • ₹{property.price?.toLocaleString('en-IN')}/night
                        </p>
                        {approval === 'rejected' && property.rejectionReason && (
                          <p className="text-xs text-red-600 dark:text-red-400 mt-2 line-clamp-2">
                            Reason: {property.rejectionReason}
                          </p>
                        )}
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
        ) : activeTab === 'bookings' ? (
          <div className="space-y-4">
            {hostBookings.length === 0 ? (
              <div className="card p-12 text-center">
                <p className="text-[#5e554a] dark:text-[#aaa398] text-sm">No bookings yet. Reservations for your stays will appear here.</p>
              </div>
            ) : (
              hostBookings.map(booking => {
                const fallbackImg = getFallbackImageByKey(booking.property?._id || booking._id);
                const paymentStatus = booking.payment?.status || 'pending';
                return (
                  <div key={booking._id} className="group card card-3d-lift p-5 flex flex-col md:flex-row justify-between gap-4">
                    <div className="flex gap-4">
                      <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-[#efe9df] dark:bg-[#262421]">
                        <img
                          src={extractImageUrl(booking.property?.images?.[0], fallbackImg, { width: 320, quality: 74 })}
                          onError={handleImageFallback(fallbackImg)}
                          alt={getListingImageAlt(booking.property, 0, 'reservation')}
                          loading="lazy"
                          decoding="async"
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
                        <div className="flex flex-wrap gap-2 mt-2">
                          <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium capitalize ${
                            booking.status === 'rejected'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                              : booking.status === 'confirmed'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'
                          }`}>
                            {booking.status}
                          </span>
                          {booking.hostDecision?.status && booking.hostDecision.status !== 'pending' && (
                            <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                              booking.hostDecision.status === 'accepted'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                            }`}>
                              Host {booking.hostDecision.status}
                            </span>
                          )}
                          <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                            paymentStatus === 'paid'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : paymentStatus === 'refund_pending' || paymentStatus === 'refunded'
                                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          }`}>
                            Payment: {PAYMENT_LABELS[paymentStatus] || paymentStatus}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end justify-between gap-2">
                      <p className="font-medium text-lg text-[#1f1b16] dark:text-[#efe9de] tabular-nums">
                        ₹{booking.pricing?.totalAmount?.toLocaleString('en-IN')}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {['pending', 'confirmed'].includes(booking.status) && booking.hostDecision?.status !== 'accepted' && (
                          rejectingId === booking._id ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={rejectNote}
                                onChange={e => setRejectNote(e.target.value)}
                                placeholder="Reason (optional)"
                                className="input-field !py-1 !px-2 text-xs w-40"
                              />
                              <button
                                type="button"
                                onClick={() => handleRespondBooking(booking._id, 'reject', rejectNote)}
                                disabled={respondingId === booking._id}
                                className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                              >
                                {respondingId === booking._id ? 'Saving…' : 'Confirm reject'}
                              </button>
                              <button
                                type="button"
                                onClick={() => { setRejectingId(null); setRejectNote(''); }}
                                className="text-xs text-[#7b7266] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRespondBooking(booking._id, 'accept')}
                                disabled={respondingId === booking._id}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <FiCheck className="w-3.5 h-3.5" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => { setRejectingId(booking._id); setRejectNote(''); }}
                                disabled={respondingId === booking._id}
                                className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <FiX className="w-3.5 h-3.5" /> Reject
                              </button>
                            </>
                          )
                        )}
                        {booking.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleMarkCompleted(booking._id)}
                            disabled={completingId === booking._id}
                            className="btn-secondary !py-1.5 !px-3 text-xs cursor-pointer disabled:opacity-50"
                          >
                            {completingId === booking._id ? 'Updating…' : 'Mark completed'}
                          </button>
                        )}
                        <Link to={`/bookings/${booking._id}`} className="text-sm text-primary-600 dark:text-primary-400 hover:underline font-medium">
                          Manage →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Payout Summary + Table */}
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Gross earnings', value: `₹${(summary.grossEarnings || 0).toLocaleString('en-IN')}` },
                  { label: 'Pending payout', value: `₹${(summary.pendingPayouts || 0).toLocaleString('en-IN')}` },
                  { label: 'Paid out', value: `₹${(summary.paidPayouts || 0).toLocaleString('en-IN')}` },
                  { label: 'Refunds', value: `₹${(summary.refundAdjustments || 0).toLocaleString('en-IN')}` }
                ].map(card => (
                  <div key={card.label} className="card p-4">
                    <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{card.label}</p>
                    <p className="text-lg font-medium mt-1.5 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{card.value}</p>
                  </div>
                ))}
              </div>

              <div className="card p-6">
                <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Payout ledger</h2>
                {payoutLoading ? (
                  <p className="text-sm text-[#7b7266]">Loading payout ledger…</p>
                ) : payoutData.entries.length === 0 ? (
                  <p className="text-sm text-[#7b7266]">No paid bookings recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                          <th className="py-2.5 pr-3 font-medium">Property</th>
                          <th className="py-2.5 pr-3 font-medium">Guest</th>
                          <th className="py-2.5 pr-3 font-medium">Amount</th>
                          <th className="py-2.5 pr-3 font-medium">Payment</th>
                          <th className="py-2.5 font-medium">Payout</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                        {payoutData.entries.map(entry => (
                          <tr key={entry._id}>
                            <td className="py-3 pr-3 font-medium text-[#1f1b16] dark:text-[#efe9de] max-w-[180px] truncate">
                              <Link to={`/bookings/${entry._id}`} className="hover:underline">
                                {entry.property?.title || 'Stay'}
                              </Link>
                            </td>
                            <td className="py-3 pr-3 text-[#5e554a] dark:text-[#aaa398]">{entry.guest?.name || 'Guest'}</td>
                            <td className="py-3 pr-3 tabular-nums">₹{(entry.totalAmount || 0).toLocaleString('en-IN')}</td>
                            <td className="py-3 pr-3 text-xs">{PAYMENT_LABELS[entry.paymentStatus] || entry.paymentStatus}</td>
                            <td className="py-3">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                entry.payoutStatus === 'paid'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  : entry.payoutStatus === 'processing'
                                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                    : 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'
                              }`}>
                                {PAYOUT_LABELS[entry.payoutStatus] || entry.payoutStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Payout Account Form */}
            <div className="lg:col-span-5">
              <div className="card p-6 space-y-5">
                <div>
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Payout account</h2>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-1">
                    Configure where your confirmed booking payouts should be settled.
                  </p>
                </div>

                {savedPayout.method && (
                  <div className="p-3.5 rounded-xl bg-[#f7f4ee] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs space-y-1">
                    <p className="font-medium text-[#1f1b16] dark:text-[#efe9de]">
                      Saved method: <span className="uppercase">{savedPayout.method}</span>
                    </p>
                    {savedPayout.method === 'upi' ? (
                      <p className="text-[#5e554a] dark:text-[#aaa398]">UPI ID: {savedPayout.upiId}</p>
                    ) : (
                      <p className="text-[#5e554a] dark:text-[#aaa398]">
                        {savedPayout.bankName} • ••••{savedPayout.accountNumberLast4} ({savedPayout.ifscCode})
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={handleSavePayoutDetails} className="space-y-4">
                  <div className="flex gap-2">
                    {[
                      { id: 'upi', label: 'UPI ID' },
                      { id: 'bank', label: 'Bank Account' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPayoutForm(f => ({ ...f, method: opt.id }))}
                        className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                          payoutForm.method === opt.id
                            ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#1f1b16] border-[#1f1b16] dark:border-[#efe9de]'
                            : 'bg-transparent border-[#1f1b16]/15 dark:border-[#efe9de]/15 text-[#5e554a] dark:text-[#aaa398]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1 block">Account holder name</label>
                    <input
                      type="text"
                      value={payoutForm.accountHolderName}
                      onChange={e => setPayoutForm(f => ({ ...f, accountHolderName: e.target.value }))}
                      placeholder="Full legal name"
                      required={payoutForm.method === 'bank'}
                      className="input-field text-sm"
                    />
                  </div>

                  {payoutForm.method === 'upi' ? (
                    <div>
                      <label className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1 block">UPI ID *</label>
                      <input
                        type="text"
                        required
                        value={payoutForm.upiId}
                        onChange={e => setPayoutForm(f => ({ ...f, upiId: e.target.value }))}
                        placeholder="name@okaxis"
                        className="input-field text-sm"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1 block">Bank name *</label>
                        <input
                          type="text"
                          required
                          value={payoutForm.bankName}
                          onChange={e => setPayoutForm(f => ({ ...f, bankName: e.target.value }))}
                          placeholder="e.g., HDFC Bank"
                          className="input-field text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1 block">
                          Account number {savedPayout.accountNumberLast4 ? `(leave blank to keep ••••${savedPayout.accountNumberLast4})` : '*'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required={!savedPayout.accountNumberLast4}
                          value={payoutForm.accountNumber}
                          onChange={e => setPayoutForm(f => ({ ...f, accountNumber: e.target.value.replace(/\D/g, '').slice(0, 18) }))}
                          placeholder="9–18 digits"
                          className="input-field text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[#5e554a] dark:text-[#aaa398] mb-1 block">IFSC code *</label>
                        <input
                          type="text"
                          required
                          maxLength={11}
                          value={payoutForm.ifscCode}
                          onChange={e => setPayoutForm(f => ({ ...f, ifscCode: e.target.value.toUpperCase() }))}
                          placeholder="HDFC0001234"
                          className="input-field text-sm uppercase"
                        />
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={savingPayout}
                    className="btn-primary w-full flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50"
                  >
                    <FiSave className="w-4 h-4" />
                    {savingPayout ? 'Saving…' : 'Save payout details'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HostDashboard;
