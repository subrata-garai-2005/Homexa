import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import { FiDownload, FiSearch, FiShield, FiExternalLink } from 'react-icons/fi';

const AdminDashboard = () => {
  const { user } = useSelector(s => s.auth);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [properties, setProperties] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [contacts, setContacts] = useState([]);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) {
      return;
    }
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
        setContacts(ctRes.data.messages || []);
      } catch (err) {
        if (!cancelled) {
          toast.error(err.response?.data?.message || 'Failed to load admin dashboard');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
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

  const handleContactStatus = async (contactId, nextStatus) => {
    try {
      const res = await api.patch(`/admin/contacts/${contactId}`, { status: nextStatus });
      setContacts(prev => prev.map(c => (c._id === contactId ? res.data.contact : c)));
      toast.success('Inquiry status updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update inquiry');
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
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="card p-8 max-w-md text-center">
          <div className="w-12 h-12 rounded-xl bg-[#efe9df] dark:bg-[#262421] flex items-center justify-center mx-auto mb-4 text-primary-500">
            <FiShield className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-medium text-[#1f1b16] dark:text-[#efe9de]">Admin access required</h1>
          <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mt-2">
            This workspace is restricted to platform administrators.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/dashboard" className="btn-primary text-sm">Go to user dashboard</Link>
            <Link to="/" className="btn-secondary text-sm">Home</Link>
          </div>
        </div>
      </div>
    );
  }

  const stats = overview?.stats || {};
  const series = overview?.monthlySeries || [];
  const maxRevenue = Math.max(...series.map(s => s.revenue), 1);
  const propertyTypes = overview?.propertyTypes || [];
  const maxTypeCount = Math.max(...propertyTypes.map(t => t.count), 1);

  const filteredUsers = users.filter(u => {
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
              Manage platform users, property availability, support inquiries, and CSV reports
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
            { label: 'Total users', value: stats.totalUsers ?? 0, meta: `${stats.hostUsers ?? 0} hosts` },
            { label: 'Properties', value: stats.totalProperties ?? 0, meta: `${stats.activeProperties ?? 0} active` },
            { label: 'Bookings', value: stats.totalBookings ?? 0, meta: `${stats.openContacts ?? 0} open inquiries` },
            { label: 'Confirmed revenue', value: `₹${(stats.totalRevenue ?? 0).toLocaleString('en-IN')}`, meta: 'Across completed & confirmed' }
          ].map(item => (
            <div key={item.label} className="card p-5">
              <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">{item.label}</p>
              <p className="text-2xl font-medium mt-2 text-[#1f1b16] dark:text-[#efe9de] tabular-nums">{item.value}</p>
              <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-1 tabular-nums">{item.meta}</p>
            </div>
          ))}
        </div>

        {/* Navigation tabs */}
        <div className="flex flex-wrap gap-1 bg-[#efe9df]/70 dark:bg-[#1c1a18] p-1 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 w-fit">
          {[
            { id: 'overview', label: 'Overview & reports' },
            { id: 'users', label: `Users (${users.length})` },
            { id: 'properties', label: `Listings (${properties.length})` },
            { id: 'inquiries', label: `Bookings & inquiries (${bookings.length + contacts.length})` }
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
                {/* Main 6-month revenue chart (2/3 width) */}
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
                              isCurrent
                                ? 'bg-primary-500'
                                : 'bg-[#cec4b8] dark:bg-[#35312b]'
                            }`}
                            style={{ height: `${pct}%` }}
                            title={`${item.label}: ₹${item.revenue.toLocaleString('en-IN')} (${item.bookings} bookings)`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-4 pt-2.5">
                    {series.map((item) => (
                      <div key={item.label} className="flex-1 text-center text-xs text-[#7b7266] dark:text-[#8a847a]">
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Narrow ranked breakdown list (1/3 width) */}
                <div className="lg:col-span-4 card p-6">
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-1">Inventory by type</h2>
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a] mb-5">Active and paused catalog share</p>
                  <div className="space-y-4">
                    {propertyTypes.length === 0 ? (
                      <p className="text-sm text-[#7b7266]">No properties indexed yet.</p>
                    ) : (
                      propertyTypes.map((pt) => (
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
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de]">Registered accounts</h2>
                  <div className="relative w-full sm:w-72">
                    <FiSearch className="w-4 h-4 text-[#7b7266] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={userQuery}
                      onChange={e => setUserQuery(e.target.value)}
                      placeholder="Filter by name or email"
                      className="input-field !pl-9 !py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                        <th className="py-3 pr-4 font-medium">Name</th>
                        <th className="py-3 pr-4 font-medium">Email</th>
                        <th className="py-3 pr-4 font-medium">Role</th>
                        <th className="py-3 font-medium">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                      {filteredUsers.map(u => (
                        <tr key={u._id}>
                          <td className="py-3 pr-4 font-medium text-[#1f1b16] dark:text-[#efe9de]">{u.name}</td>
                          <td className="py-3 pr-4 text-[#5e554a] dark:text-[#aaa398]">{u.email}</td>
                          <td className="py-3 pr-4">
                            <select
                              value={u.role}
                              onChange={e => handleRoleChange(u._id, e.target.value)}
                              disabled={String(u._id) === String(user._id)}
                              className="px-2.5 py-1 rounded-md border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#fdfbf7] dark:bg-[#262421] text-xs font-medium cursor-pointer disabled:opacity-60"
                            >
                              <option value="guest">guest</option>
                              <option value="host">host</option>
                              <option value="admin">admin</option>
                            </select>
                          </td>
                          <td className="py-3 text-xs text-[#7b7266] dark:text-[#8a847a] tabular-nums">
                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'properties' && (
              <div className="card p-6">
                <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Property content</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs text-[#7b7266] dark:text-[#8a847a]">
                        <th className="py-3 pr-4 font-medium">Title</th>
                        <th className="py-3 pr-4 font-medium">City</th>
                        <th className="py-3 pr-4 font-medium">Host</th>
                        <th className="py-3 pr-4 font-medium">Rate</th>
                        <th className="py-3 pr-4 font-medium">Status</th>
                        <th className="py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
                      {properties.map(p => (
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
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${p.isAvailable ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398]'}`}>
                              {p.isAvailable ? 'Active' : 'Paused'}
                            </span>
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() => handleToggleProperty(p._id)}
                              className="btn-secondary !py-1 !px-3 text-xs cursor-pointer"
                            >
                              {p.isAvailable ? 'Pause' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'inquiries' && (
              <div className="grid lg:grid-cols-2 gap-6">
                {/* Recent bookings */}
                <div className="card p-6">
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Recent bookings</h2>
                  {bookings.length === 0 ? (
                    <p className="text-sm text-[#7b7266]">No bookings recorded yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {bookings.slice(0, 12).map(b => (
                        <div key={b._id} className="p-3.5 rounded-xl bg-[#f7f4ee] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] truncate">{b.property?.title || 'Stay'}</p>
                            <p className="text-xs text-[#5e554a] dark:text-[#aaa398] mt-0.5">
                              {b.guest?.name || 'Guest'} • {b.status}
                            </p>
                          </div>
                          <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums shrink-0">
                            ₹{(b.pricing?.totalAmount || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Contact inquiries */}
                <div className="card p-6">
                  <h2 className="font-medium text-base text-[#1f1b16] dark:text-[#efe9de] mb-4">Contact inquiries</h2>
                  {contacts.length === 0 ? (
                    <p className="text-sm text-[#7b7266]">No contact messages received yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {contacts.map(c => (
                        <div key={c._id} className="p-3.5 rounded-xl bg-[#f7f4ee] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de]">{c.subject}</p>
                              <p className="text-xs text-[#5e554a] dark:text-[#aaa398]">{c.name} • {c.email}</p>
                            </div>
                            <select
                              value={c.status}
                              onChange={e => handleContactStatus(c._id, e.target.value)}
                              className="px-2 py-1 rounded border border-[#1f1b16]/15 dark:border-[#efe9de]/15 bg-[#fdfbf7] dark:bg-[#1c1a18] text-xs cursor-pointer"
                            >
                              <option value="new">New</option>
                              <option value="in_progress">In progress</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </div>
                          <p className="text-xs text-[#5e554a] dark:text-[#aaa398] leading-relaxed">{c.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
