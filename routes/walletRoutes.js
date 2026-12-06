import express from 'express';
import { getMyWallet, topUpWallet, payForBooking } from '../controllers/walletController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMyWallet);
router.post('/topup', authorize('customer'), topUpWallet);
router.post('/pay/:bookingId', authorize('customer'), payForBooking);

export default router;
