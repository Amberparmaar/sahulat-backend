import express from 'express';
import {
  getMyProviderProfile,
  updateProviderProfile,
  uploadProviderDocuments,
  createProviderService,
  toggleServiceActive,
  upsertAvailability,
} from '../controllers/providerController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';
import { uploadDocumentMiddleware } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.use(protect, authorize('provider'));

router.get('/me', getMyProviderProfile);
router.patch('/me', updateProviderProfile);
router.post('/documents', uploadDocumentMiddleware.array('documents', 4), uploadProviderDocuments);
router.post('/services', createProviderService);
router.patch('/services/:id/toggle', toggleServiceActive);
router.put('/availability', upsertAvailability);

export default router;
