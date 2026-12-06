import { Provider } from '../models/Provider.js';
import { Service } from '../models/Service.js';
import { ServiceCategory } from '../models/ServiceCategory.js';
import { Availability } from '../models/Availability.js';
import { Booking } from '../models/Booking.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanString, isValidObjectId } from '../utils/sanitize.js';
import { uploadBufferToCloudinary } from '../utils/cloudinary.js';
import { notifyAdmins } from '../utils/notificationService.js';

export const getMyProviderProfile = asyncHandler(async (req, res) => {
  let provider = await Provider.findOne({ userId: req.user._id })
    .populate('categories', 'name slug icon group')
    .populate('userId', 'name email phone area city avatarUrl');

  if (!provider) {
    provider = await Provider.create({
      userId: req.user._id,
      businessName: `${req.user.name} Services`,
      areas: [req.user.area || 'DHA Phase 5'],
      city: req.user.city || 'Karachi',
      verificationStatus: 'pending',
    });
    provider = await Provider.findById(provider._id)
      .populate('categories', 'name slug icon group')
      .populate('userId', 'name email phone area city avatarUrl');
  }

  const [services, availability, bookingsSummary] = await Promise.all([
    Service.find({ providerId: provider._id }).populate('categoryId', 'name icon'),
    Availability.find({ providerId: provider._id }).sort({ date: 1 }),
    Booking.aggregate([
      { $match: { providerId: provider._id } },
      { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
    ]),
  ]);

  return sendResponse(res, 200, 'Provider dashboard data loaded.', {
    provider,
    services,
    availability,
    bookingsSummary,
  });
});

export const updateProviderProfile = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) {
    throw new ApiError(404, 'Provider profile not found.');
  }

  if (typeof req.body.businessName === 'string' && req.body.businessName.trim()) {
    provider.businessName = cleanString(req.body.businessName, 120);
  }
  if (typeof req.body.bio === 'string') {
    provider.bio = cleanString(req.body.bio, 600);
  }
  if (typeof req.body.cnicNumber === 'string') {
    provider.cnicNumber = cleanString(req.body.cnicNumber, 25);
  }
  if (typeof req.body.city === 'string' && req.body.city.trim()) {
    provider.city = cleanString(req.body.city, 60);
  }
  if (typeof req.body.experienceYears === 'number' && req.body.experienceYears >= 0) {
    provider.experienceYears = Math.min(60, Number(req.body.experienceYears));
  }
  if (typeof req.body.isAvailable === 'boolean') {
    provider.isAvailable = req.body.isAvailable;
  }
  if (Array.isArray(req.body.areas)) {
    provider.areas = req.body.areas
      .map((a) => cleanString(String(a), 80))
      .filter(Boolean)
      .slice(0, 15);
  }
  if (Array.isArray(req.body.categories)) {
    const validIds = req.body.categories.filter((id) => isValidObjectId(String(id)));
    provider.categories = validIds;
  }

  await provider.save();
  const populated = await Provider.findById(provider._id).populate('categories', 'name slug icon group');

  return sendResponse(res, 200, 'Provider profile updated.', { provider: populated });
});

export const uploadProviderDocuments = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) {
    throw new ApiError(404, 'Provider profile not found.');
  }

  const files = req.files || [];
  if (!files.length) {
    throw new ApiError(400, 'Please attach at least one verification document (JPG, PNG, WebP, or PDF).');
  }

  const docType = ['cnic_front', 'cnic_back', 'certificate', 'license', 'other'].includes(
    req.body.docType
  )
    ? req.body.docType
    : 'cnic_front';

  const uploadedDocs = [];
  for (const file of files) {
    const result = await uploadBufferToCloudinary(file, 'sahulat/provider-docs');
    uploadedDocs.push({
      docType,
      url: result.url,
      publicId: result.publicId,
      originalName: cleanString(file.originalname, 120),
      mimeType: file.mimetype,
      size: file.size,
      storageMode: result.storageMode,
    });
  }

  provider.documents.push(...uploadedDocs);
  if (provider.verificationStatus === 'rejected') {
    provider.verificationStatus = 'pending';
    provider.verificationNotes = 'Resubmitted documents for verification review.';
  }
  await provider.save();

  await notifyAdmins({
    title: 'Provider Verification Document Uploaded',
    message: `${provider.businessName} uploaded ${uploadedDocs.length} verification document(s).`,
    type: 'verification',
  });

  return sendResponse(res, 201, 'Verification document(s) uploaded successfully.', {
    documents: provider.documents,
    verificationStatus: provider.verificationStatus,
  });
});

export const createProviderService = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) {
    throw new ApiError(404, 'Provider profile not found.');
  }

  const categoryId = cleanString(req.body.categoryId, 40);
  const title = cleanString(req.body.title, 120);
  const description = cleanString(req.body.description || '', 600);
  const price = Number(req.body.price);
  const durationMinutes = Number(req.body.durationMinutes || 60);

  if (!isValidObjectId(categoryId)) {
    throw new ApiError(400, 'Valid service category is required.');
  }
  const category = await ServiceCategory.findById(categoryId);
  if (!category) {
    throw new ApiError(404, 'Selected category does not exist.');
  }
  if (!title || title.length < 3) {
    throw new ApiError(400, 'Service title must be at least 3 characters.');
  }
  if (!Number.isFinite(price) || price < 100 || price > 500000) {
    throw new ApiError(400, 'Price must be between PKR 100 and PKR 500,000.');
  }

  const areaTags = Array.isArray(req.body.areaTags) && req.body.areaTags.length
    ? req.body.areaTags.map((a) => cleanString(String(a), 80)).filter(Boolean)
    : provider.areas;

  const service = await Service.create({
    providerId: provider._id,
    categoryId: category._id,
    title,
    description,
    price: Math.round(price),
    durationMinutes: Math.max(15, Math.min(480, Math.round(durationMinutes))),
    areaTags,
  });

  if (!provider.categories.some((c) => c.toString() === category._id.toString())) {
    provider.categories.push(category._id);
    await provider.save();
  }

  const populated = await Service.findById(service._id).populate('categoryId', 'name icon');
  return sendResponse(res, 201, 'Service offering created.', { service: populated });
});

export const toggleServiceActive = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid service ID.');
  }

  const provider = await Provider.findOne({ userId: req.user._id });
  const service = await Service.findById(id);
  if (!service || !provider || service.providerId.toString() !== provider._id.toString()) {
    throw new ApiError(404, 'Service not found or access denied.');
  }

  service.isActive = !service.isActive;
  await service.save();

  return sendResponse(res, 200, 'Service visibility updated.', { service });
});

export const upsertAvailability = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) {
    throw new ApiError(404, 'Provider profile not found.');
  }

  const date = cleanString(req.body.date, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiError(400, 'Date must be formatted as YYYY-MM-DD.');
  }

  const rawSlots = Array.isArray(req.body.timeSlots) ? req.body.timeSlots : [];
  const cleanSlots = rawSlots
    .filter((s) => s && /^\d{2}:\d{2}$/.test(s.startTime) && /^\d{2}:\d{2}$/.test(s.endTime))
    .map((s) => ({
      startTime: s.startTime,
      endTime: s.endTime,
      isBlocked: Boolean(s.isBlocked),
      bookingId: isValidObjectId(String(s.bookingId)) ? s.bookingId : null,
    }));

  const doc = await Availability.findOneAndUpdate(
    { providerId: provider._id, date },
    { providerId: provider._id, date, timeSlots: cleanSlots },
    { new: true, upsert: true, runValidators: true }
  );

  return sendResponse(res, 200, 'Availability schedule saved.', { availability: doc });
});
