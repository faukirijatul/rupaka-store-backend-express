import express from 'express';
import * as orderController from '../controllers/order.controller.js';
import { checkAuth } from '../middleware/check-auth.js';
import { apiWriteLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import { orderSchema, stripeVerifySchema, orderStatusSchema } from '../schemas/order.schema.js';
import { checkRole } from '../middleware/check-role.js';

const router = express.Router();

router.post('/orders', apiWriteLimiter, checkAuth, validate(orderSchema), orderController.createOrder);
router.get('/orders', checkAuth, orderController.getUserOrders);

router.get('/orders/all', checkAuth, checkRole('admin'), orderController.getAllOrders);

router.post(
  '/orders/verify-stripe',
  apiWriteLimiter,
  checkAuth,
  validate(stripeVerifySchema),
  orderController.stripeVerify
);
router.post('/webhook', express.raw({ type: '*/*' }), orderController.stripeWebhook);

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
