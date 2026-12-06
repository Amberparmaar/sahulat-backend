import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { getIO } from './socket.js';

/**
 * MongoDB-first hybrid notification dispatcher:
 * 1. Persists Notification record in MongoDB before emitting.
 * 2. Emits over Socket.IO when a persistent Socket.IO server is attached.
 * 3. HTTP polling clients fetch the exact same MongoDB records and deduplicate by _id.
 */
export const createAndDispatchNotification = async ({
  userId,
  title,
  message,
  type = 'system',
  relatedBookingId = null,
  trackingNumber = '',
  extraSocketEvent = null,
  extraSocketPayload = null,
}) => {
  const notification = await Notification.create({
    userId,
    title,
    message,
    type,
    relatedBookingId,
    trackingNumber,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${userId.toString()}`).emit('notification:new', {
      notification: notification.toObject(),
    });
    if (extraSocketEvent && extraSocketPayload) {
      io.to(`user:${userId.toString()}`).emit(extraSocketEvent, extraSocketPayload);
    }
  }

  return notification;
};

export const notifyAdmins = async ({ title, message, type = 'system', relatedBookingId = null, trackingNumber = '' }) => {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  if (!admins.length) return [];

  const docs = await Notification.insertMany(
    admins.map((admin) => ({
      userId: admin._id,
      title,
      message,
      type,
      relatedBookingId,
      trackingNumber,
    }))
  );

  const io = getIO();
  if (io) {
    docs.forEach((doc) => {
      io.to(`user:${doc.userId.toString()}`).emit('notification:new', {
        notification: doc.toObject(),
      });
    });
  }

  return docs;
};
