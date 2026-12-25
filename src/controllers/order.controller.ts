import type { RequestHandler } from 'express';

import * as orderSvc from '../services/order.service.js';
import type { CreateOrderBody, VerifyStripeBody } from '../types/index.js';
import { AppError } from '../utils/app-error.js';
import { asyncHandler } from '../utils/async-handler.js';

export const createOrder: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const body = req.body as CreateOrderBody;

  if (!body.paymentMethod) {
    throw new AppError(400, 'paymentMethod is required (cod or online)');
  }

  if (body.paymentMethod === 'cod') {
    const order = await orderSvc.createCODOrder(userId, body);
    return res.status(201).json({ success: true, message: 'Order created successfully', order });
  }

  if (body.paymentMethod === 'online') {
    const result = await orderSvc.createOnlineOrder(userId, body);
    return res.status(200).json({
      success: true,
      message: 'Stripe checkout session created',
      url: result.session.url,
    });
  }

  throw new AppError(400, "Invalid paymentMethod. Use 'cod' or 'online'");
});

export const stripeVerify: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const { orderId, session_id } = req.body as VerifyStripeBody;
  const order = await orderSvc.verifyStripePayment(userId, orderId, session_id);
  return res.status(200).json({ success: true, message: 'Payment Verified', order });
});

export const stripeWebhook: RequestHandler = async (req, res, next) => {
  const sigHeader = req.headers['stripe-signature'];
  if (!sigHeader) {
    res.status(400).send('Missing Stripe-Signature header');
    return;
  }

  try {
    const event = orderSvc.constructWebhookEvent(req.body, sigHeader as string);
    const result = await orderSvc.handleStripeWebhookEvent(event);
    res.status(200).json(result);
  } catch (err: unknown) {
    const error = err as Error;
    if (error.message?.includes('stripe')) {
      res.status(400).send(`Webhook Error: ${error.message}`);
      return;
    }
    next(err);
  }
};

export const getUserOrders: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const result = await orderSvc.getUserOrdersService(userId);
  return res.status(200).json(result);
});

export const getAllOrders: RequestHandler = asyncHandler(async (req, res) => {
  const result = await orderSvc.getAllOrdersService(req.query as Record<string, unknown>);
  return res.status(200).json(result);
});

export const getOrderById: RequestHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user!._id.toString();
  const isAdmin = req.user!.role === 'admin';

  const order = await orderSvc.getOrderByIdService(orderId, userId, isAdmin);
  return res.status(200).json({ success: true, order });
});

export const updateOrderStatus: RequestHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status } = req.body as { status: string };

  if (!orderId) {
    throw new AppError(400, 'Order ID is required');
  }

  const updatedOrder = await orderSvc.updateOrderStatusService(orderId, status as any);
  return res.status(200).json({
    success: true,
    message: 'Order status updated successfully',
    order: updatedOrder,
  });
});
