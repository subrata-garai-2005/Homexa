import express from 'express';
import {
  getAdminOverview,
  listUsers,
  updateUserRole,
  verifyHost,
  toggleBlockUser,
  deleteUser,
  listAdminProperties,
  togglePropertyAvailability,
  updatePropertyApproval,
  deleteAdminProperty,
  listAdminBookings,
  updateBookingPayoutStatus,
  listContactMessages,
  updateContactStatus,
  exportAdminReportCsv
} from '../controllers/adminController.js';
import { protect, authorizeAdmin } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';

const router = express.Router();

router.use(protect, authorizeAdmin);

router.get('/overview', getAdminOverview);
router.get('/users', listUsers);
router.put('/users/:id/role', validateObjectId('id'), updateUserRole);
router.patch('/users/:id/verify-host', validateObjectId('id'), verifyHost);
router.patch('/users/:id/block', validateObjectId('id'), toggleBlockUser);
router.delete('/users/:id', validateObjectId('id'), deleteUser);
router.get('/properties', listAdminProperties);
router.patch('/properties/:id/toggle', validateObjectId('id'), togglePropertyAvailability);
router.patch('/properties/:id/approval', validateObjectId('id'), updatePropertyApproval);
router.delete('/properties/:id', validateObjectId('id'), deleteAdminProperty);
router.get('/bookings', listAdminBookings);
router.patch('/bookings/:id/payout', validateObjectId('id'), updateBookingPayoutStatus);
router.get('/contacts', listContactMessages);
router.patch('/contacts/:id', validateObjectId('id'), updateContactStatus);
router.get('/reports/export', exportAdminReportCsv);

export default router;
