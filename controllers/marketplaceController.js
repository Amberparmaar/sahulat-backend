import { ServiceCategory } from '../models/ServiceCategory.js';
import { Service } from '../models/Service.js';
import { Provider } from '../models/Provider.js';
import { Review } from '../models/Review.js';
import { PolicyFaq } from '../models/PolicyFaq.js';
import { Availability } from '../models/Availability.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString, isValidObjectId } from '../utils/sanitize.js';

export const getCategories = asyncHandler(async (req, res) => {
  const categories = await ServiceCategory.find({ isActive: true }).sort({ group: 1, name: 1 });
  return sendResponse(res, 200, 'Service categories retrieved.', { categories });
});

export const getServices = asyncHandler(async (req, res) => {
  const search = cleanString(req.query.search || '', 100);
  const categoryId = cleanString(req.query.categoryId || '', 40);
  const area = cleanString(req.query.area || '', 80);
  const verifiedOnly = req.query.verifiedOnly !== 'false';

  const serviceFilter = { isActive: true };
  if (categoryId && isValidObjectId(categoryId)) {
    serviceFilter.categoryId = categoryId;
  }
  if (area && area !== 'All') {
    serviceFilter.areaTags = { $regex: area, $options: 'i' };
  }
  if (search) {
    serviceFilter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const services = await Service.find(serviceFilter)
    .populate({
      path: 'providerId',
      select: 'businessName bio areas city verificationStatus isAvailable ratingAverage ratingCount totalCompletedJobs userId',
      populate: { path: 'userId', select: 'name avatarUrl' },
    })
    .populate('categoryId', 'name slug icon group')
    .sort({ createdAt: -1 });

  const filtered = services.filter((svc) => {
    if (!svc.providerId) return false;
    if (verifiedOnly && svc.providerId.verificationStatus !== 'verified') return false;
    return true;
  });

  return sendResponse(res, 200, 'Services retrieved.', { services: filtered });
});

export const getProviders = asyncHandler(async (req, res) => {
  const search = cleanString(req.query.search || '', 100);
  const categoryId = cleanString(req.query.categoryId || '', 40);
  const area = cleanString(req.query.area || '', 80);

  const filter = { verificationStatus: 'verified' };
  if (categoryId && isValidObjectId(categoryId)) {
    filter.categories = categoryId;
  }
  if (area && area !== 'All') {
    filter.areas = { $regex: area, $options: 'i' };
  }
  if (search) {
    filter.$or = [
      { businessName: { $regex: search, $options: 'i' } },
      { bio: { $regex: search, $options: 'i' } },
    ];
  }

  const providers = await Provider.find(filter)
    .populate('userId', 'name avatarUrl city area')
    .populate('categories', 'name slug icon group')
    .sort({ ratingAverage: -1, totalCompletedJobs: -1 });

  return sendResponse(res, 200, 'Verified providers retrieved.', { providers });
});

export const getProviderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid provider ID.');
  }

  const provider = await Provider.findById(id)
    .populate('userId', 'name avatarUrl city area')
    .populate('categories', 'name slug icon group');

  if (!provider) {
    throw new ApiError(404, 'Provider not found.');
  }

  const [services, reviews, availability] = await Promise.all([
    Service.find({ providerId: provider._id, isActive: true }).populate('categoryId', 'name icon'),
    Review.find({ providerId: provider._id })
      .populate('customerId', 'name area')
      .sort({ createdAt: -1 })
      .limit(10),
    Availability.find({
      providerId: provider._id,
      date: { $gte: new Date().toISOString().slice(0, 10) },
    }).sort({ date: 1 }),
  ]);

  return sendResponse(res, 200, 'Provider profile retrieved.', {
    provider,
    services,
    reviews,
    availability,
  });
});

export const getPoliciesFaq = asyncHandler(async (req, res) => {
  const faqs = await PolicyFaq.find().sort({ order: 1 });
  return sendResponse(res, 200, 'Policies and FAQs retrieved.', { faqs });
});

export const getMarketplaceAreas = asyncHandler(async (req, res) => {
  const areas = [
    'DHA Phase 5',
    'DHA Phase 6',
    'Clifton Block 4',
    'Gulshan-e-Iqbal',
    'PECHS Block 6',
    'Bahria Town',
    'Model Town',
    'F-7 Markaz',
  ];
  return sendResponse(res, 200, 'Supported service areas retrieved.', { areas });
});
