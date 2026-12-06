import express from 'express';
import {
  getAdminOverview,
  getAdminCustomers,
  toggleUserStatus,
  getAdminProviders,
  verifyProviderApplication,
  createCategory,
  getAdminBookings,
  createAdminInvite,
  exportBookingsCsv,
} from '../controllers/adminController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/overview', getAdminOverview);
router.get('/customers', getAdminCustomers);
router.patch('/users/:id/toggle-status', toggleUserStatus);
router.get('/providers', getAdminProviders);
router.patch('/providers/:id/verify', verifyProviderApplication);
router.post('/categories', createCategory);
router.get('/bookings', getAdminBookings);
router.get('/bookings/export-csv', exportBookingsCsv);
router.post('/invites', createAdminInvite);

export default router;
