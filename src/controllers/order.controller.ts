import type { RequestHandler } from 'express';

import * as orderSvc from '../services/order.service.js';
import type { CreateOrderBody } from '../types/index.js';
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
    const requestOrigin = (req.headers?.origin || req.headers?.referer) as string | undefined;
    const result = await orderSvc.createOnlineOrder(userId, body, requestOrigin);
    return res.status(200).json({
      success: true,
      message: 'Midtrans checkout session created',
      url: result.url,
      order: result.order,
    });
  }

  throw new AppError(400, "Invalid paymentMethod. Use 'cod' or 'online'");
});

export const checkPaymentStatus: RequestHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user!._id.toString();
  const isAdmin = req.user!.role === 'admin';

  const result = await orderSvc.checkOrderPaymentStatusService(userId, orderId, isAdmin);
  return res.status(200).json({ success: true, ...result });
});

export const midtransWebhook: RequestHandler = asyncHandler(async (req, res) => {
  const result = await orderSvc.handleMidtransWebhookService(req.body as Record<string, string>);
  return res.status(200).json(result);
});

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

export const getOrderTracking: RequestHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user!._id.toString();
  const isAdmin = req.user!.role === 'admin';

  const result = await orderSvc.getOrderTrackingService(orderId, userId, isAdmin);
  return res.status(200).json({ success: true, ...result });
});

export const updateOrderStatus: RequestHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status, trackingNumber } = req.body as { status: string; trackingNumber?: string };

  if (!orderId) {
    throw new AppError(400, 'Order ID is required');
  }

  const updatedOrder =
    trackingNumber !== undefined
      ? await orderSvc.updateOrderStatusService(orderId, status as any, trackingNumber)
      : await orderSvc.updateOrderStatusService(orderId, status as any);
  return res.status(200).json({
    success: true,
    message: 'Order status updated successfully',
    order: updatedOrder,
  });
});
