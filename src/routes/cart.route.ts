import express from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { checkAuth } from '../middleware/check-auth.js';
import { apiWriteLimiter } from '../middleware/rate-limit.js';

const router = express.Router();

router.post('/', apiWriteLimiter, checkAuth, cartController.createCartItem);

router.get('/', checkAuth, cartController.getCart);

router.put('/', apiWriteLimiter, checkAuth, cartController.updateCartItem);

router.delete('/products/:productId/:size', apiWriteLimiter, checkAuth, cartController.removeFromCart);

export default router;
