import User from '../models/User.js';
import Property from '../models/Property.js';
import Booking from '../models/Booking.js';
import ContactMessage from '../models/ContactMessage.js';
import RefreshToken from '../models/RefreshToken.js';
import { escapeRegex } from '../services/propertyService.js';
import { deleteFromImageKit } from '../config/imagekit.js';
import { logger } from '../utils/logger.js';

const escapeCsvCell = (val) => {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const getAdminOverview = async (req, res) => {
  try {
    const [
      totalUsers,
      blockedUsers,
      hostUsers,
      verifiedHosts,
      pendingVerifications,
      totalProperties,
      activeProperties,
      pendingProperties,
      approvedProperties,
      rejectedProperties,
      totalBookings,
      refundPendingCount,
      openContacts,
      confirmedBookings,
      recentBookings,
      recentContacts,
      propertyTypes
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isBlocked: true }),
      User.countDocuments({ role: 'host' }),
      User.countDocuments({ role: 'host', hostVerified: true }),
      User.countDocuments({ role: 'host', hostVerified: { $ne: true } }),
      Property.countDocuments(),
      Property.countDocuments({ isAvailable: true }),
      Property.countDocuments({ approvalStatus: 'pending' }),
      Property.countDocuments({
        $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
      }),
      Property.countDocuments({ approvalStatus: 'rejected' }),
      Booking.countDocuments(),
      Booking.countDocuments({ 'payment.status': 'refund_pending' }),
      ContactMessage.countDocuments({ status: { $in: ['new', 'in_progress'] } }),
      Booking.find({ status: { $in: ['confirmed', 'completed'] } })
        .select('pricing.totalAmount createdAt status')
        .lean(),
      Booking.find()
        .sort({ createdAt: -1 })
        .limit(8)
        .populate('guest', 'name email')
        .populate('property', 'title location.city')
        .lean(),
      ContactMessage.find().sort({ createdAt: -1 }).limit(8).lean(),
      Property.aggregate([
        { $group: { _id: '$propertyType', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);

    const totalRevenue = confirmedBookings.reduce(
      (sum, b) => sum + (Number(b.pricing?.totalAmount) || 0),
      0
    );

    // Build 6-month revenue & booking count series
    const now = new Date();
    const monthlySeries = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = d.toLocaleString('en-US', { month: 'short' });
      const matching = confirmedBookings.filter((b) => {
        const created = new Date(b.createdAt);
        return created >= d && created < next;
      });
      monthlySeries.push({
        label,
        revenue: matching.reduce((s, b) => s + (Number(b.pricing?.totalAmount) || 0), 0),
        bookings: matching.length
      });
    }

    res.json({
      success: true,
      stats: {
        totalUsers,
        blockedUsers,
        hostUsers,
        verifiedHosts,
        pendingVerifications,
        totalProperties,
        activeProperties,
        pendingProperties,
        approvedProperties,
        rejectedProperties,
        totalBookings,
        refundPendingCount,
        openContacts,
        totalRevenue
      },
      monthlySeries,
      propertyTypes: propertyTypes.map((p) => ({ type: p._id || 'other', count: p.count })),
      recentBookings,
      recentContacts
    });
  } catch (error) {
    logger.error('Admin overview failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to load admin overview' });
  }
};

export const listUsers = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const role = String(req.query.role || '').trim();
    const filter = {};
    if (q) {
      const escapedQ = escapeRegex(q);
      filter.$or = [
        { name: { $regex: escapedQ, $options: 'i' } },
        { email: { $regex: escapedQ, $options: 'i' } }
      ];
    }
    if (role && ['guest', 'host', 'admin'].includes(role)) {
      filter.role = role;
    }

    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, users });
  } catch (error) {
    logger.error('Admin listUsers failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to load users' });
  }
};

export const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!['guest', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role must be guest or admin. Hosting is managed by admins.' });
    }

    if (String(id) === String(req.user._id) && role !== 'admin') {
      return res.status(400).json({ success: false, message: 'You cannot remove your own admin role' });
    }

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const previousRole = user.role;
    user.role = role;
    user.isHost = role === 'admin';
    if (role === 'guest') {
      user.hostVerified = false;
      user.hostVerifiedAt = null;
      user.hostVerifiedBy = null;
      if (previousRole === 'admin') {
        user.tokenVersion = Number(user.tokenVersion || 0) + 1;
      }
    } else if (role === 'admin') {
      user.hostVerified = true;
      user.hostVerifiedAt = new Date();
      user.hostVerifiedBy = req.user._id;
    }
    await user.save();

    if (role === 'guest' && previousRole === 'admin') {
      await RefreshToken.updateMany(
        { user: user._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'role_demoted' } }
      );
    }

    res.json({ success: true, message: 'User role updated', user });
  } catch (error) {
    logger.error('Admin updateUserRole failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update user role' });
  }
};

export const verifyHost = async (req, res) => {
  try {
    const { id } = req.params;
    const { verified } = req.body || {};

    if (typeof verified !== 'boolean') {
      return res.status(400).json({ success: false, message: 'verified must be a boolean' });
    }

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Separate host accounts are disabled. Only admin accounts manage listings.'
      });
    }

    user.hostVerified = verified;
    user.hostVerifiedAt = verified ? new Date() : null;
    user.hostVerifiedBy = verified ? req.user._id : null;
    await user.save();

    res.json({
      success: true,
      message: verified ? 'Host verified successfully' : 'Host verification removed',
      user
    });
  } catch (error) {
    logger.error('Admin verifyHost failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update host verification' });
  }
};

export const toggleBlockUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { isBlocked } = req.body || {};

    if (typeof isBlocked !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isBlocked must be a boolean' });
    }

    if (String(id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot block your own account' });
    }

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.isBlocked = isBlocked;
    if (isBlocked) {
      user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    }
    await user.save();

    if (isBlocked) {
      await RefreshToken.updateMany(
        { user: user._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'user_blocked' } }
      );
    }

    res.json({
      success: true,
      message: isBlocked ? 'User blocked successfully' : 'User unblocked successfully',
      user
    });
  } catch (error) {
    logger.error('Admin toggleBlockUser failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update user status' });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (String(id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    const user = await User.findById(id).select('+avatarFileId');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const avatarFileId = user.avatarFileId || '';

    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'account_deleted' } }
    );
    await user.deleteOne();

    if (avatarFileId) {
      await deleteFromImageKit(avatarFileId).catch(() => {});
    }

    res.json({ success: true, message: 'User deleted successfully', deletedUserId: id });
  } catch (error) {
    logger.error('Admin deleteUser failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to delete user' });
  }
};

export const updateBookingPayoutStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { payoutStatus, paymentStatus, refundId } = req.body || {};

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    if (!booking.payment) booking.payment = {};

    if (payoutStatus !== undefined) {
      if (!['pending', 'processing', 'paid', 'not_applicable'].includes(payoutStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid payout status' });
      }
      if (payoutStatus === 'paid' && !['confirmed', 'completed'].includes(booking.status)) {
        return res.status(400).json({ success: false, message: 'Only confirmed or completed bookings can be marked paid out' });
      }
      booking.payment.payoutStatus = payoutStatus;
    }

    if (paymentStatus !== undefined) {
      if (paymentStatus !== 'refunded') {
        return res.status(400).json({ success: false, message: 'Only marking refund_pending bookings as refunded is allowed here' });
      }
      if (booking.payment.status !== 'refund_pending') {
        return res.status(400).json({ success: false, message: 'Only refund-pending bookings can be marked refunded' });
      }
      booking.payment.status = 'refunded';
      booking.payment.refundedAt = new Date();
      booking.payment.payoutStatus = 'not_applicable';
      if (refundId) booking.payment.refundId = String(refundId).trim().slice(0, 80);
    }

    await booking.save();

    const populated = await booking.populate([
      { path: 'guest', select: 'name email' },
      { path: 'host', select: 'name email' },
      { path: 'property', select: 'title location.city' }
    ]);

    res.json({ success: true, message: 'Payment/payout status updated', booking: populated });
  } catch (error) {
    logger.error('Admin updateBookingPayoutStatus failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update payout status' });
  }
};

export const listAdminProperties = async (req, res) => {
  try {
    const properties = await Property.find()
      .populate('host', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, properties });
  } catch (error) {
    logger.error('Admin listProperties failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to load properties' });
  }
};

export const togglePropertyAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    const property = await Property.findById(id);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }
    property.isAvailable = !property.isAvailable;
    await property.save();

    res.json({
      success: true,
      message: property.isAvailable ? 'Property activated' : 'Property paused',
      property
    });
  } catch (error) {
    logger.error('Admin toggleProperty failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update property' });
  }
};

export const updatePropertyApproval = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body || {};

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be approved, rejected, or pending'
      });
    }

    const property = await Property.findById(id).populate('host', 'name email');
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    property.approvalStatus = status;
    if (status === 'approved') {
      property.rejectionReason = '';
      property.isAvailable = true;
    } else if (status === 'rejected') {
      property.rejectionReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
      property.isAvailable = false;
    } else {
      property.rejectionReason = '';
    }

    await property.save();

    res.json({
      success: true,
      message: status === 'approved'
        ? 'Property approved'
        : status === 'rejected'
          ? 'Property rejected'
          : 'Property moved to pending review',
      property
    });
  } catch (error) {
    logger.error('Admin updatePropertyApproval failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update property approval status' });
  }
};

export const deleteAdminProperty = async (req, res) => {
  try {
    const { id } = req.params;
    const property = await Property.findById(id);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    const activeBookings = await Booking.find({
      property: property._id,
      status: { $in: ['confirmed', 'pending'] },
      checkOut: { $gt: new Date() }
    });

    if (activeBookings.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete property with active or upcoming bookings'
      });
    }

    const fileIds = (property.images || []).map((img) => img?.fileId).filter(Boolean);
    await property.deleteOne();
    if (fileIds.length > 0) {
      await Promise.allSettled(fileIds.map((fid) => deleteFromImageKit(fid)));
    }
    res.json({ success: true, message: 'Property deleted', deletedPropertyId: id });
  } catch (error) {
    logger.error('Admin deleteProperty failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to delete property' });
  }
};

export const listAdminBookings = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate('guest', 'name email')
      .populate('host', 'name email')
      .populate('property', 'title location.city')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, bookings });
  } catch (error) {
    logger.error('Admin listBookings failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to load bookings' });
  }
};

export const listContactMessages = async (req, res) => {
  try {
    const messages = await ContactMessage.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, messages });
  } catch (error) {
    logger.error('Admin listContacts failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to load contact messages' });
  }
};

export const updateContactStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminNotes } = req.body || {};

    if (!['new', 'in_progress', 'resolved'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const msg = await ContactMessage.findById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Contact message not found' });
    }

    msg.status = status;
    if (adminNotes !== undefined) msg.adminNotes = String(adminNotes).slice(0, 1000);
    await msg.save();

    res.json({ success: true, message: 'Inquiry status updated', contact: msg });
  } catch (error) {
    logger.error('Admin updateContactStatus failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update inquiry' });
  }
};

export const exportAdminReportCsv = async (req, res) => {
  try {
    const type = String(req.query.type || 'bookings').toLowerCase();
    let headers = [];
    let rows = [];

    if (type === 'users') {
      const users = await User.find().select('-password').sort({ createdAt: -1 }).lean();
      headers = ['ID', 'Name', 'Email', 'Role', 'IsHost', 'HostVerified', 'Phone', 'Joined'];
      rows = users.map((u) => [
        u._id,
        u.name,
        u.email,
        u.role,
        u.isHost ? 'Yes' : 'No',
        u.hostVerified ? 'Yes' : 'No',
        u.phone || '',
        u.createdAt ? new Date(u.createdAt).toISOString() : ''
      ]);
    } else if (type === 'properties') {
      const props = await Property.find().populate('host', 'name email').sort({ createdAt: -1 }).lean();
      headers = ['ID', 'Title', 'City', 'Type', 'PriceINR', 'Available', 'HostName', 'HostEmail'];
      rows = props.map((p) => [
        p._id,
        p.title,
        p.location?.city || '',
        p.propertyType,
        p.price,
        p.isAvailable ? 'Active' : 'Paused',
        p.host?.name || '',
        p.host?.email || ''
      ]);
    } else {
      const bookings = await Booking.find()
        .populate('guest', 'name email')
        .populate('property', 'title location.city')
        .sort({ createdAt: -1 })
        .lean();
      headers = ['BookingID', 'Property', 'City', 'Guest', 'GuestEmail', 'Status', 'TotalINR', 'PaymentStatus', 'PayoutStatus', 'RefundAmountINR', 'CheckIn', 'CheckOut'];
      rows = bookings.map((b) => [
        b._id,
        b.property?.title || '',
        b.property?.location?.city || '',
        b.guest?.name || '',
        b.guest?.email || '',
        b.status,
        b.pricing?.totalAmount || 0,
        b.payment?.status || 'pending',
        b.payment?.payoutStatus || 'pending',
        b.payment?.refundAmount || b.cancellation?.refundAmount || 0,
        b.checkIn ? new Date(b.checkIn).toISOString().slice(0, 10) : '',
        b.checkOut ? new Date(b.checkOut).toISOString().slice(0, 10) : ''
      ]);
    }

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="homexa-${type}-report.csv"`);
    res.status(200).send(csv);
  } catch (error) {
    logger.error('Admin export CSV failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to export report' });
  }
};
