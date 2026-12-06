import express from 'express';
import {
  getCategories,
  getServices,
  getProviders,
  getProviderById,
  getPoliciesFaq,
  getMarketplaceAreas,
} from '../controllers/marketplaceController.js';

const router = express.Router();

router.get('/categories', getCategories);
router.get('/services', getServices);
router.get('/providers', getProviders);
router.get('/providers/:id', getProviderById);
router.get('/policies-faq', getPoliciesFaq);
router.get('/areas', getMarketplaceAreas);

export default router;
