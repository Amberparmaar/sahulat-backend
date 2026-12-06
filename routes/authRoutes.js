import express from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  uploadAvatar,
} from '../controllers/authController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadAvatarMiddleware } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.patch('/profile', protect, updateProfile);
router.post('/avatar', protect, uploadAvatarMiddleware.single('avatar'), uploadAvatar);

export default router;
