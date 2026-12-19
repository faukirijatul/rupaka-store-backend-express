import express from 'express';
import * as orderController from '../controllers/order.controller.js';
import { checkAuth } from '../middleware/check-auth.js';
import { apiWriteLimiter } from '../middleware/rate-limit.js';

const router = express.Router();

router.post('/orders', apiWriteLimiter, checkAuth, orderController.createOrder);
router.get('/orders', checkAuth, orderController.getUserOrders);
router.get('/orders/all', checkAuth, orderController.getAllOrders);
router.post('/orders/verify-stripe', apiWriteLimiter, checkAuth, orderController.stripeVerify);
router.post('/webhook', express.raw({ type: '*/*' }), orderController.stripeWebhook);
router.get('/orders/:orderId', checkAuth, orderController.getOrderById);
router.put('/orders/:orderId', apiWriteLimiter, checkAuth, orderController.updateOrderStatus);

export default router;
