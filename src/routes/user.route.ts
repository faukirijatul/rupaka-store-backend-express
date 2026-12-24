import express from 'express';

import * as userController from '@/controllers/user.controller.js';
import { checkAuth } from '@/middleware/check-auth.js';
import { authLimiter } from '@/middleware/rate-limit.js';
import { validate } from '@/middleware/validate.js';
import { checkRole } from '@/middleware/check-role.js';
import { registerSchema } from '@/schemas/register.js';
import { loginSchema } from '@/schemas/login.js';
import { forgotSchema } from '@/schemas/forgotPassword.js';
import { resetPasswordSchema } from '@/schemas/resetPassword.js';
import { updateUserSchema } from '@/schemas/profile.js';

const router = express.Router();

router.post('/auth/register', authLimiter, validate(registerSchema), userController.register);
router.post('/auth/login', authLimiter, validate(loginSchema), userController.login);
router.post('/auth/forgot-password', authLimiter, validate(forgotSchema), userController.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(resetPasswordSchema), userController.resetPassword);
router.post('/auth/logout', checkAuth, userController.logout);
router.get('/users/me', checkAuth, userController.getUserProfile);
router.put('/users/profile', checkAuth, validate(updateUserSchema), userController.updateUser);

export default router;
