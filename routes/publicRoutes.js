import express from 'express';
import { getPublicTracking } from '../controllers/bookingController.js';

const router = express.Router();

router.get('/track/:trackingNumber', getPublicTracking);

export default router;
