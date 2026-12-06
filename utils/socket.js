import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, getAllowedOrigins } from '../config/env.js';
import { User } from '../models/User.js';

let ioInstance = null;

export const initSocketServer = (httpServer) => {
  const allowedOrigins = getAllowedOrigins();
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication token required for socket connection'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.userId).select('_id name role isActive');
      if (!user || !user.isActive) {
        return next(new Error('User account is inactive or unavailable'));
      }

      socket.user = {
        userId: user._id.toString(),
        name: user.name,
        role: user.role,
      };
      next();
    } catch (err) {
      next(new Error('Invalid or expired socket authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { userId, role } = socket.user;
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    socket.emit('socket:ready', {
      connected: true,
      userId,
      role,
    });

    socket.on('disconnect', () => {
      // Room cleanup handled automatically by Socket.IO
    });
  });

  return ioInstance;
};

export const getIO = () => ioInstance;
