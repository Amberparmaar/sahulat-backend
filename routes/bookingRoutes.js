import express from 'express';
import {
  createBooking,
  getMyBookings,
  getBookingById,
  updateBookingStatus,
  getBookingReceipt,
  submitReview,
} from '../controllers/bookingController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMyBookings);
router.post('/', authorize('customer'), createBooking);
router.get('/:id', getBookingById);
router.patch('/:id/status', updateBookingStatus);
router.get('/:id/receipt', getBookingReceipt);
router.post('/:id/review', authorize('customer'), submitReview);

export default router;
