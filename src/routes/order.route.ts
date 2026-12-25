import express from 'express';

import * as orderController from '../controllers/order.controller.js';
import { checkAuth } from '../middleware/check-auth.js';
import { apiWriteLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import { orderSchema, orderStatusSchema } from '../schemas/order.schema.js';
import { checkRole } from '../middleware/check-role.js';

const router = express.Router();

router.post('/orders', apiWriteLimiter, checkAuth, validate(orderSchema), orderController.createOrder);
router.get('/orders', checkAuth, orderController.getUserOrders);

router.get('/orders/all', checkAuth, checkRole('admin'), orderController.getAllOrders);

router.post('/webhooks/midtrans', orderController.midtransWebhook);

router.get('/orders/:orderId/payment-status', checkAuth, orderController.checkPaymentStatus);
router.get('/orders/:orderId/tracking', checkAuth, orderController.getOrderTracking);
router.get('/orders/:orderId', checkAuth, orderController.getOrderById);

router.put(
  '/orders/:orderId',
  apiWriteLimiter,
  checkAuth,
  checkRole('admin'),
  validate(orderStatusSchema),
  orderController.updateOrderStatus
);

export default router;
