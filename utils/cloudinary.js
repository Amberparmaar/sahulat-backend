import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

const hasCloudinaryConfig = Boolean(
  env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
);

if (hasCloudinaryConfig) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

export const uploadBufferToCloudinary = async (file, folder = 'sahulat/uploads') => {
  if (!file || !file.buffer) {
    throw new Error('No file buffer provided for upload.');
  }

  if (hasCloudinaryConfig) {
    return new Promise((resolve, reject) => {
      const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
          use_filename: false,
          unique_filename: true,
        },
        (error, result) => {
          if (error || !result) {
            return reject(error || new Error('Cloudinary upload failed.'));
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            storageMode: 'cloudinary',
          });
        }
      );
      stream.end(file.buffer);
    });
  }

  if (env.nodeEnv === 'production') {
    throw new Error('Cloudinary credentials are not configured on the server.');
  }

  // Preview/development fallback when Cloudinary credentials are not configured yet
  const base64 = file.buffer.toString('base64');
  return {
    url: `data:${file.mimetype};base64,${base64}`,
    publicId: `preview_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    storageMode: 'preview-inline',
  };
};

export const deleteCloudinaryAsset = async (publicId) => {
  if (!hasCloudinaryConfig || !publicId || publicId.startsWith('preview_')) {
    return;
  }
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.warn('[Cloudinary] Failed to delete previous asset:', err.message);
  }
};
