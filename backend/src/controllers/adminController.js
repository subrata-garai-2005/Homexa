import User from '../models/User.js';
import Property from '../models/Property.js';
import Booking from '../models/Booking.js';
import ContactMessage from '../models/ContactMessage.js';
import { escapeRegex } from '../services/propertyService.js';
import { logger } from '../utils/logger.js';

const escapeCsvCell = (val) => {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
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
      hostUsers,
      totalProperties,
      activeProperties,
      totalBookings,
      openContacts,
      confirmedBookings,
      recentBookings,
      recentContacts,
      propertyTypes
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ $or: [{ isHost: true }, { role: 'host' }] }),
      Property.countDocuments(),
      Property.countDocuments({ isAvailable: true }),
      Booking.countDocuments(),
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
        hostUsers,
        totalProperties,
        activeProperties,
        totalBookings,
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

    if (!['guest', 'host', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role must be guest, host, or admin' });
    }

    if (String(id) === String(req.user._id) && role !== 'admin') {
      return res.status(400).json({ success: false, message: 'You cannot remove your own admin role' });
    }

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.role = role;
    user.isHost = role === 'host' || role === 'admin';
    await user.save();

    res.json({ success: true, message: 'User role updated', user });
  } catch (error) {
    logger.error('Admin updateUserRole failed', { errMessage: error.message });
    res.status(500).json({ success: false, message: 'Failed to update user role' });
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
      headers = ['ID', 'Name', 'Email', 'Role', 'IsHost', 'Phone', 'Joined'];
      rows = users.map((u) => [
        u._id,
        u.name,
        u.email,
        u.role,
        u.isHost ? 'Yes' : 'No',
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
      headers = ['BookingID', 'Property', 'City', 'Guest', 'GuestEmail', 'Status', 'TotalINR', 'PaymentStatus', 'CheckIn', 'CheckOut'];
      rows = bookings.map((b) => [
        b._id,
        b.property?.title || '',
        b.property?.location?.city || '',
        b.guest?.name || '',
        b.guest?.email || '',
        b.status,
        b.pricing?.totalAmount || 0,
        b.payment?.status || 'pending',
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
