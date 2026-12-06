import crypto from 'crypto';

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  jwtSecret: process.env.JWT_SECRET?.trim() || fallbackJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminInviteCode: process.env.ADMIN_INVITE_CODE?.trim() || '',
  clientUrl: process.env.CLIENT_URL?.trim() || '',
  appUrl: process.env.APP_URL?.trim() || 'http://localhost:3000',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() || '',
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() || '',
  },
  smtp: {
    host: process.env.SMTP_HOST?.trim() || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER?.trim() || '',
    pass: process.env.SMTP_PASS?.trim() || '',
    from: process.env.SMTP_FROM?.trim() || 'Sahulat <no-reply@sahulat.pk>',
  },
};

export const getAllowedOrigins = () => {
  const origins = new Set([
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
    'https://sahulat-frontend-five.vercel.app/'
  ]);
  if (env.clientUrl) {
    env.clientUrl.split(',').forEach((o) => {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    });
  }
  if (env.appUrl && env.appUrl !== 'MY_APP_URL') {
    origins.add(env.appUrl);
  }
  return Array.from(origins);
};
