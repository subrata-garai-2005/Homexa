import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import NotFound from '../NotFound';
import { FiDownload, FiSearch, FiExternalLink, FiCheckCircle, FiTrash2, FiSlash, FiCheck, FiX } from 'react-icons/fi';

const PAYMENT_STATUS_STYLE = {
  paid: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
  pending: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300',
  failed: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300',
  refund_pending: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300',
  refunded: 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'
};

const AdminDashboard = () => {
  const { user } = useSelector(s => s.auth);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [properties, setProperties] = useState([]);
  const [deletingPropId, setDeletingPropId] = useState(null);
  const [rejectingPropId, setRejectingPropId] = useState(null);
  const [propRejectReason, setPropRejectReason] = useState('');
  const [bookings, setBookings] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [noteDrafts, setNoteDrafts] = useState({});

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const [ovRes, usrRes, propRes, bkRes, ctRes] = await Promise.all([
          api.get('/admin/overview'),
          api.get('/admin/users'),
          api.get('/admin/properties'),
          api.get('/admin/bookings'),
          api.get('/admin/contacts')
        ]);
        if (cancelled) return;
        setOverview(ovRes.data);
        setUsers(usrRes.data.users || []);
        setProperties(propRes.data.properties || []);
        setBookings(bkRes.data.bookings || []);
        const msgs = ctRes.data.messages || [];
        setContacts(msgs);
        const notes = {};
        msgs.forEach(m => { notes[m._id] = m.adminNotes || ''; });
        setNoteDrafts(notes);
      } catch (err) {
        if (!cancelled) {
          toast.error(err.response?.data?.message || 'Failed to load admin dashboard');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isAdmin]);

  const handleRoleChange = async (userId, nextRole) => {
    try {
      const res = await api.put(`/admin/users/${userId}/role`, { role: nextRole });
      setUsers(prev => prev.map(u => (u._id === userId ? res.data.user : u)));
      toast.success('User role updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update role');
    }
  };

  const handleVerifyHost = async (userId, nextVerified) => {
    try {
      const res = await api.patch(`/admin/users/${userId}/verify-host`, { verified: nextVerified });
      setUsers(prev => prev.map(u => (u._id === userId ? res.data.user : u)));
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update host verification');
    }
  };

  const handleToggleBlockUser = async (userId, nextBlocked) => {
    try {
      const res = await api.patch(`/admin/users/${userId}/block`, { isBlocked: nextBlocked });
      setUsers(prev => prev.map(u => (u._id === userId ? res.data.user : u)));
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user status');
    }
  };

  const handleDeleteUser = async (userId) => {
    if (deletingUserId !== userId) {
      setDeletingUserId(userId);
      return;
    }
    setDeletingUserId(null);
    try {
      await api.delete(`/admin/users/${userId}`);
      setUsers(prev => prev.filter(u => u._id !== userId));
      toast.success('User deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete user');
    }
  };

  const handlePropertyApproval = async (propertyId, status, reason = '') => {
    try {
      const res = await api.patch(`/admin/properties/${propertyId}/approval`, { status, reason });
      setProperties(prev =>
        prev.map(p => (p._id === propertyId ? res.data.property : p))
      );
      setRejectingPropId(null);
      setPropRejectReason('');
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update approval status');
    }
  };

  const handleToggleProperty = async (propertyId) => {
    try {
      const res = await api.patch(`/admin/properties/${propertyId}/toggle`);
      setProperties(prev =>
        prev.map(p => (p._id === propertyId ? { ...p, isAvailable: res.data.property.isAvailable } : p))
      );
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to toggle property');
    }
  };

  const handleDeleteProperty = async (propertyId) => {
    if (deletingPropId !== propertyId) {
      setDeletingPropId(propertyId);
      return;
    }
    setDeletingPropId(null);
    try {
      await api.delete(`/admin/properties/${propertyId}`);
      setProperties(prev => prev.filter(p => p._id !== propertyId));
      toast.success('Property deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete property');
    }
  };

  const handleBookingPayoutUpdate = async (bookingId, payload) => {
    try {
      const res = await api.patch(`/admin/bookings/${bookingId}/payout`, payload);
      setBookings(prev => prev.map(b => (b._id === bookingId ? res.data.booking : b)));
      toast.success('Updated booking payment/payout');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update payout status');
    }
  };

  const handleContactUpdate = async (contactId, nextStatus, adminNotes) => {
    try {
      const res = await api.patch(`/admin/contacts/${contactId}`, { status: nextStatus, adminNotes });
      setContacts(prev => prev.map(c => (c._id === contactId ? res.data.contact : c)));
      toast.success('Complaint updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update complaint');
    }
  };

  const handleDownloadCsv = async (type) => {
    try {
      const res = await api.get(`/admin/reports/export?type=${type}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `homexa-${type}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Exported ${type} CSV report`);
    } catch {
      toast.error('Could not export report');
    }
  };

  if (!isAdmin) {
    return <NotFound />;
  }

  const stats = overview?.stats || {};
  const series = overview?.monthlySeries || [];
  const maxRevenue = Math.max(...series.map(s => s.revenue), 1);
  const propertyTypes = overview?.propertyTypes || [];
  const maxTypeCount = Math.max(...propertyTypes.map(t => t.count), 1);

  const filteredUsers = users.filter(u => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (!userQuery.trim()) return true;
    const q = userQuery.toLowerCase();
    return u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Admin dashboard</h1>
            <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-1">
              Manage users, verify hosts, moderate listings, handle complaints, and settle payouts
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleDownloadCsv('bookings')} className="btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <FiDownload className="w-3.5 h-3.5" /> Bookings CSV
            </button>
            <button type="button" onClick={() => handleDownloadCsv('users')} className="btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <FiDownload className="w-3.5 h-3.5" /> Users CSV
            </button>
            <button type="button" onClick={() => handleDownloadCsv('properties')} className="btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <FiDownload className="w-3.5 h-3.5" /> Properties CSV
            </button>
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total users', value: stats.totalUsers ?? 0, meta: `${stats.hostUsers ?? 0} hosts • ${stats.blockedUsers ?? 0} blocked` },
            { label: 'Properties', value: stats.totalProperties ?? 0, meta: `${stats.approvedProperties ?? 0} approved • ${stats.pendingProperties ?? 0} pending` },
            { label: 'Bookings & refunds', value: stats.totalBookings ?? 0, meta: `${stats.refundPendingCount ?? 0} refunds pending` },
            { label: 'Confirmed revenue', value: `₹${(stats.totalRevenue ?? 0).toLocaleString('en-IN')}`, meta: `${stats.openContacts ?? 0} open complaints` }
          ].map(item => (
            <div key={item.label} className="card p-5 bg-white/80 dark:bg-[#1c1a18]/75 backdrop-blur-md">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{item.label}</p>
              <p className="text-2xl font-medium mt-2 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{item.value}</p>
              <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-1 tabular-nums">{item.meta}</p>
            </div>
          ))}
        </div>

        {/* Navigation tabs */}
        <div className="flex flex-wrap gap-1 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'users', label: `Users & hosts (${users.length})` },
            { id: 'properties', label: `Listings (${properties.length})` },
            { id: 'bookings', label: `Bookings & payouts (${bookings.length})` },
            { id: 'complaints', label: `Complaints (${contacts.length})` }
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

        {loading ? (
          <div className="card p-10 text-center text-sm text-[#5e554a] dark:text-[#aaa398]">Loading platform telemetry…</div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 card p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Monthly confirmed revenue</h2>
                      <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">Last 6 months in INR</p>
                    </div>
                    <span className="text-xs text-[#7b7266] dark:text-[#8a847a] tabular-nums">
                      Current month highlighted
                    </span>
                  </div>

                  <div className="h-64 flex items-end gap-4 pt-6 border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                    {series.map((item, idx) => {
                      const pct = Math.max(Math.round((item.revenue / maxRevenue) * 100), item.revenue > 0 ? 8 : 3);
                      const isCurrent = idx === series.length - 1;
                      return (
                        <div key={item.label} className="flex-1 flex flex-col items-center justify-end h-full gap-2">
                          <span className="text-[11px] text-[#7b7266] dark:text-[#8a847a] tabular-nums">
                            {item.revenue > 0 ? `₹${Math.round(item.revenue / 1000)}k` : '₹0'}
                          </span>
                          <div
                            className={`w-full max-w-[56px] rounded-t-md transition-colors ${
                              isCurrent ? 'bg-primary-500' : 'bg-[#cec4b8] dark:bg-[#35312b]'
                            }`}
                            style={{ height: `${pct}%` }}
                            title={`${item.label}: ₹${item.revenue.toLocaleString('en-IN')} (${item.bookings} bookings)`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-4 pt-2.5">
                    {series.map(item => (
                      <div key={item.label} className="flex-1 text-center text-xs text-[#7b7266] dark:text-[#8a847a]">
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-4 card p-6">
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-1">Inventory by type</h2>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mb-5">Active and paused catalog share</p>
                  <div className="space-y-4">
                    {propertyTypes.length === 0 ? (
                      <p className="text-sm text-[#7b7266]">No properties indexed yet.</p>
                    ) : (
                      propertyTypes.map(pt => (
                        <div key={pt.type}>
                          <div className="flex justify-between text-sm mb-1.5">
                            <span className="capitalize text-[#1f1b16] dark:text-[#efe9de]">{pt.type}</span>
                            <span className="text-[#5e554a] dark:text-[#aaa398] tabular-nums">{pt.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded bg-[#efe9df] dark:bg-[#262421] overflow-hidden">
                            <div
                              className="h-full bg-[#5e554a] dark:bg-[#aaa398] rounded"
                              style={{ width: `${Math.round((pt.count / maxTypeCount) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Users &amp; host verification</h2>
                  <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <select
                      value={roleFilter}
                      onChange={e => setRoleFilter(e.target.value)}
                      className="input-field !py-2 text-sm sm:w-36 cursor-pointer"
                    >
                      <option value="all">All roles</option>
                      <option value="guest">Guest</option>
                      <option value="host">Host</option>
                      <option value="admin">Admin</option>
                    </select>
                    <div className="relative w-full sm:w-64">
                      <FiSearch className="w-4 h-4 text-[#7b7266] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={userQuery}
                        onChange={e => setUserQuery(e.target.value)}
                        placeholder="Filter by name or email"
                        className="input-field !pl-9 !py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                        <th className="py-3 pr-4 font-medium">Name</th>
                        <th className="py-3 pr-4 font-medium">Email</th>
                        <th className="py-3 pr-4 font-medium">Role</th>
                        <th className="py-3 pr-4 font-medium">Status</th>
                        <th className="py-3 pr-4 font-medium">Host verification</th>
                        <th className="py-3 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                      {filteredUsers.map(u => {
                        const isHostUser = u.role === 'host' || u.isHost;
                        const isSelf = String(u._id) === String(user._id);
                        return (
                          <tr key={u._id}>
                            <td className="py-3 pr-4 font-medium text-[#1f1b16] dark:text-[#efe9de]">{u.name}</td>
                            <td className="py-3 pr-4 text-[#5e554a] dark:text-[#aaa398]">{u.email}</td>
                            <td className="py-3 pr-4">
                              <select
                                value={u.role}
                                onChange={e => handleRoleChange(u._id, e.target.value)}
                                disabled={isSelf}
                                className="px-2.5 py-1 rounded-md border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#fdfbf7] dark:bg-[#262421] text-xs font-medium cursor-pointer disabled:opacity-60"
                              >
                                <option value="guest">guest</option>
                                <option value="host">host</option>
                                <option value="admin">admin</option>
                              </select>
                            </td>
                            <td className="py-3 pr-4">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                u.isBlocked
                                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              }`}>
                                {u.isBlocked ? 'Blocked' : 'Active'}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              {isHostUser && u.role !== 'admin' ? (
                                <div className="flex items-center gap-2">
                                  {u.hostVerified ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                                      <FiCheckCircle className="w-3 h-3" /> Verified
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                                      Pending
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyHost(u._id, !u.hostVerified)}
                                    className="btn-secondary !py-1 !px-2.5 text-xs cursor-pointer"
                                  >
                                    {u.hostVerified ? 'Revoke' : 'Verify host'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#7b7266] dark:text-[#8a847a]">
                                  {u.role === 'admin' ? 'Platform admin' : '—'}
                                </span>
                              )}
                            </td>
                            <td className="py-3">
                              {isSelf ? (
                                <span className="text-xs text-[#7b7266] dark:text-[#8a847a]">You</span>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBlockUser(u._id, !u.isBlocked)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                                      u.isBlocked
                                        ? 'border-emerald-300 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                        : 'border-amber-300 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                    }`}
                                  >
                                    <FiSlash className="w-3 h-3" /> {u.isBlocked ? 'Unblock' : 'Block'}
                                  </button>
                                  {deletingUserId === u._id ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteUser(u._id)}
                                        className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingUserId(null)}
                                        className="text-xs text-[#7b7266] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(u._id)}
                                      className="p-1.5 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                      title="Delete user"
                                    >
                                      <FiTrash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'properties' && (
              <div className="card p-6">
                <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Property listings</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                        <th className="py-3 pr-4 font-medium">Title</th>
                        <th className="py-3 pr-4 font-medium">City</th>
                        <th className="py-3 pr-4 font-medium">Host</th>
                        <th className="py-3 pr-4 font-medium">Rate</th>
                        <th className="py-3 pr-4 font-medium">Approval</th>
                        <th className="py-3 pr-4 font-medium">Availability</th>
                        <th className="py-3 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                      {properties.map(p => {
                        const approval = p.approvalStatus || 'approved';
                        return (
                          <tr key={p._id}>
                            <td className="py-3 pr-4 font-medium text-[#1f1b16] dark:text-[#efe9de] max-w-xs truncate">
                              <Link to={`/properties/${p._id}`} className="hover:underline inline-flex items-center gap-1">
                                {p.title} <FiExternalLink className="w-3 h-3 text-[#7b7266]" />
                              </Link>
                            </td>
                            <td className="py-3 pr-4 text-[#5e554a] dark:text-[#aaa398]">{p.location?.city}</td>
                            <td className="py-3 pr-4 text-[#5e554a] dark:text-[#aaa398]">{p.host?.name || 'Host'}</td>
                            <td className="py-3 pr-4 tabular-nums">₹{p.price?.toLocaleString('en-IN')}</td>
                            <td className="py-3 pr-4">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium capitalize ${
                                approval === 'approved'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  : approval === 'rejected'
                                    ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              }`}>
                                {approval}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${p.isAvailable ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'}`}>
                                {p.isAvailable ? 'Active' : 'Paused'}
                              </span>
                            </td>
                            <td className="py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                {approval !== 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => handlePropertyApproval(p._id, 'approved')}
                                    className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <FiCheck className="w-3 h-3" /> Approve
                                  </button>
                                )}
                                {rejectingPropId === p._id ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={propRejectReason}
                                      onChange={e => setPropRejectReason(e.target.value)}
                                      placeholder="Rejection reason"
                                      className="input-field !py-1 !px-2 text-xs w-36"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handlePropertyApproval(p._id, 'rejected', propRejectReason)}
                                      className="px-2 py-1 rounded-md bg-red-600 text-white text-xs font-medium cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setRejectingPropId(null); setPropRejectReason(''); }}
                                      className="text-xs text-[#7b7266] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : approval !== 'rejected' ? (
                                  <button
                                    type="button"
                                    onClick={() => { setRejectingPropId(p._id); setPropRejectReason(''); }}
                                    className="px-2.5 py-1 rounded-md border border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <FiX className="w-3 h-3" /> Reject
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleToggleProperty(p._id)}
                                  className="btn-secondary !py-1 !px-3 text-xs cursor-pointer"
                                >
                                  {p.isAvailable ? 'Pause' : 'Activate'}
                                </button>
                                {deletingPropId === p._id ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProperty(p._id)}
                                      className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingPropId(null)}
                                      className="text-xs text-[#7b7266] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProperty(p._id)}
                                    className="p-1.5 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                    title="Delete listing"
                                  >
                                    <FiTrash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'bookings' && (
              <div className="card p-6">
                <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Bookings, refunds &amp; host payouts</h2>
                {bookings.length === 0 ? (
                  <p className="text-sm text-[#7b7266]">No bookings recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                          <th className="py-3 pr-3 font-medium">Property</th>
                          <th className="py-3 pr-3 font-medium">Guest / Host</th>
                          <th className="py-3 pr-3 font-medium">Amount</th>
                          <th className="py-3 pr-3 font-medium">Status</th>
                          <th className="py-3 pr-3 font-medium">Payment</th>
                          <th className="py-3 font-medium">Payout / Refund action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                        {bookings.map(b => {
                          const payStatus = b.payment?.status || 'pending';
                          return (
                            <tr key={b._id}>
                              <td className="py-3 pr-3 font-medium text-[#1f1b16] dark:text-[#efe9de] max-w-[200px] truncate">
                                <Link to={`/bookings/${b._id}`} className="hover:underline">
                                  {b.property?.title || 'Stay'}
                                </Link>
                              </td>
                              <td className="py-3 pr-3 text-xs text-[#5e554a] dark:text-[#aaa398]">
                                <div>G: {b.guest?.name || 'Guest'}</div>
                                <div>H: {b.host?.name || 'Host'}</div>
                              </td>
                              <td className="py-3 pr-3 tabular-nums">₹{(b.pricing?.totalAmount || 0).toLocaleString('en-IN')}</td>
                              <td className="py-3 pr-3 text-xs capitalize">{b.status}</td>
                              <td className="py-3 pr-3">
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${PAYMENT_STATUS_STYLE[payStatus] || PAYMENT_STATUS_STYLE.pending}`}>
                                  {payStatus.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="py-3">
                                {payStatus === 'refund_pending' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleBookingPayoutUpdate(b._id, { paymentStatus: 'refunded' })}
                                    className="btn-secondary !py-1 !px-2.5 text-xs cursor-pointer"
                                  >
                                    Mark refunded
                                  </button>
                                ) : ['confirmed', 'completed'].includes(b.status) ? (
                                  <select
                                    value={b.payment?.payoutStatus || 'pending'}
                                    onChange={e => handleBookingPayoutUpdate(b._id, { payoutStatus: e.target.value })}
                                    className="px-2 py-1 rounded border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#fdfbf7] dark:bg-[#262421] text-xs cursor-pointer"
                                  >
                                    <option value="pending">pending</option>
                                    <option value="processing">processing</option>
                                    <option value="paid">paid</option>
                                  </select>
                                ) : (
                                  <span className="text-xs text-[#7b7266]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'complaints' && (
              <div className="card p-6 space-y-4">
                <div>
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Complaints &amp; inquiries</h2>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mt-0.5">Review customer messages, update resolution status, and save internal notes.</p>
                </div>
                {contacts.length === 0 ? (
                  <p className="text-sm text-[#7b7266]">No complaints or inquiries received yet.</p>
                ) : (
                  <div className="space-y-4">
                    {contacts.map(c => (
                      <div key={c._id} className="p-4 rounded-xl bg-[#f7f4ee] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">{c.subject}</p>
                            <p className="text-xs text-[#5e554a] dark:text-[#aaa398]">
                              {c.name} • {c.email}{c.phone ? ` • ${c.phone}` : ''}
                            </p>
                          </div>
                          <select
                            value={c.status}
                            onChange={e => handleContactUpdate(c._id, e.target.value, noteDrafts[c._id] ?? c.adminNotes)}
                            className="px-2.5 py-1 rounded border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#fdfbf7] dark:bg-[#1c1a18] text-xs cursor-pointer"
                          >
                            <option value="new">New</option>
                            <option value="in_progress">In progress</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </div>
                        <p className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">{c.message}</p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={noteDrafts[c._id] ?? ''}
                            onChange={e => setNoteDrafts(prev => ({ ...prev, [c._id]: e.target.value }))}
                            placeholder="Internal admin note…"
                            className="input-field !py-1.5 text-xs flex-1"
                          />
                          <button
                            type="button"
                            onClick={() => handleContactUpdate(c._id, c.status, noteDrafts[c._id] ?? '')}
                            className="btn-secondary !py-1.5 !px-3 text-xs cursor-pointer shrink-0"
                          >
                            Save note
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
