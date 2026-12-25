import express from 'express';

import * as userController from '../controllers/user.controller.js';
import { checkAuth, optionalAuth } from '../middleware/check-auth.js';
import { authLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import { registerSchema } from '../schemas/register.schema.js';
import { loginSchema } from '../schemas/login.schema.js';
import { forgotSchema } from '../schemas/forgot-password.schema.js';
import { resetPasswordSchema } from '../schemas/reset-password.schema.js';
import { updateUserSchema } from '../schemas/profile.schema.js';

const router = express.Router();

router.post('/auth/register', authLimiter, validate(registerSchema), userController.register);
router.post('/auth/login', authLimiter, validate(loginSchema), userController.login);
router.post('/auth/forgot-password', authLimiter, validate(forgotSchema), userController.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(resetPasswordSchema), userController.resetPassword);
router.get('/auth/session', optionalAuth, userController.getSession);
router.post('/auth/logout', checkAuth, userController.logout);
router.get('/users/me', checkAuth, userController.getUserProfile);
router.put('/users/profile', checkAuth, validate(updateUserSchema), userController.updateUser);

export default router;
