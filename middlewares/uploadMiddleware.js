import multer from 'multer';
import { ApiError } from '../utils/apiError.js';

const storage = multer.memoryStorage();

const DOCUMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const uploadDocumentMiddleware = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
    files: 4,
  },
  fileFilter: (req, file, cb) => {
    if (!DOCUMENT_MIME_TYPES.has(file.mimetype)) {
      return cb(new ApiError(400, 'Invalid file type. Allowed: JPG, PNG, WebP, or PDF.'));
    }
    cb(null, true);
  },
});

export const uploadAvatarMiddleware = multer({
  storage,
  limits: {
    fileSize: 3 * 1024 * 1024, // 3MB max
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(new ApiError(400, 'Avatar must be a JPG, PNG, or WebP image.'));
    }
    cb(null, true);
  },
});
