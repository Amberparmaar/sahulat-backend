import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Provider } from '../models/Provider.js';
import { Service } from '../models/Service.js';
import { Availability } from '../models/Availability.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Notification } from '../models/Notification.js';
import { Review } from '../models/Review.js';
import { Counter } from '../models/Counter.js';
import { AdminInvite } from '../models/AdminInvite.js';
import { seedCatalogOnlyIfEmpty } from './seedData.js';

const run = async () => {
  try {
    await connectDatabase();
    await Promise.all([
      User.deleteMany({}),
      Provider.deleteMany({}),
      Service.deleteMany({}),
      Availability.deleteMany({}),
      Booking.deleteMany({}),
      BookingStatusHistory.collection.deleteMany({}),
      Wallet.deleteMany({}),
      WalletTransaction.deleteMany({}),
      Notification.deleteMany({}),
      Review.deleteMany({}),
      Counter.deleteMany({}),
      AdminInvite.deleteMany({}),
    ]);
    await seedCatalogOnlyIfEmpty();
    console.log('[DB Clear] Cleared all users, providers, bookings, and transactions. Base categories & FAQs preserved.');
  } catch (err) {
    console.error('[DB Clear] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

run();
