import { Notification } from '../models/Notification.js';
import { ApiError, sendResponse } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId } from '../utils/sanitize.js';

export const getNotifications = asyncHandler(async (req, res) => {
  const sinceRaw = typeof req.query.since === 'string' ? req.query.since : '';
  const unreadOnly = req.query.unreadOnly === 'true';

  const filter = { userId: req.user._id };
  if (unreadOnly) {
    filter.isRead = false;
  }
  if (sinceRaw) {
    const sinceDate = new Date(sinceRaw);
    if (!Number.isNaN(sinceDate.getTime())) {
      filter.createdAt = { $gt: sinceDate };
    }
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);

  return sendResponse(res, 200, 'Notifications retrieved.', {
    notifications,
    unreadCount,
    serverTime: new Date().toISOString(),
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid notification ID.');
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user._id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  if (!notification) {
    throw new ApiError(404, 'Notification not found.');
  }

  const unreadCount = await Notification.countDocuments({
    userId: req.user._id,
    isRead: false,
  });

  return sendResponse(res, 200, 'Notification marked as read.', {
    notification,
    unreadCount,
  });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { userId: req.user._id, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  return sendResponse(res, 200, 'All notifications marked as read.', {
    unreadCount: 0,
  });
});
