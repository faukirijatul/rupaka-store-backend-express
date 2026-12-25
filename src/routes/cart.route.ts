import express from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { checkAuth } from '../middleware/check-auth.js';
import { apiWriteLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import { cartItemSchema, bulkCartSchema, updateCartSchema } from '../schemas/cart.schema.js';
import { z } from 'zod';

const router = express.Router();

router.post(
  '/',
  apiWriteLimiter,
  checkAuth,
  validate(z.union([cartItemSchema, bulkCartSchema])),
  cartController.createCartItem
);

router.get('/', checkAuth, cartController.getCart);

router.put(
  '/',
  apiWriteLimiter,
  checkAuth,
  validate(updateCartSchema),
  cartController.updateCartItem
);

router.delete(
  '/products/:productId/:size',
  apiWriteLimiter,
  checkAuth,
  cartController.removeFromCart
);

export default router;
