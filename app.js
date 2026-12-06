import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getAllowedOrigins } from './config/env.js';
import { sanitizeRequestMiddleware } from './middlewares/sanitizeMiddleware.js';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import marketplaceRoutes from './routes/marketplaceRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import publicRoutes from './routes/publicRoutes.js';

export const createApiApp = () => {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(sanitizeRequestMiddleware);

  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      service: 'Sahulat API',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/marketplace', marketplaceRoutes);
  app.use('/api/provider', providerRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/public', publicRoutes);

  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  return app;
};
