import type { RequestHandler } from 'express';

import * as cartSvc from '../services/cart.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const createCartItem: RequestHandler = asyncHandler(async (req, res, next) => {
  const { action } = req.body as { action?: string };

  if (action === 'bulk-add') return bulkAddToCart(req, res, next);
  if (action === 'add' || action === undefined) return addToCart(req, res, next);

  return res.status(400).json({
    success: false,
    message: "Invalid cart action. Use 'add' or 'bulk-add'",
  });
});

export const addToCart: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const body = req.body as {
    productId: string;
    size: string;
    quantity: number;
  };
  const result = await cartSvc.addToCartService(userId, body);
  return res.status(200).json(result);
});

export const bulkAddToCart: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const { products } = req.body as {
    products: Array<{ productId: string; size: string; quantity: number }>;
  };
  const result = await cartSvc.bulkAddToCartService(userId, products);
  return res.status(200).json(result);
});

export const getCart: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const result = await cartSvc.getCartService(userId);
  return res.status(200).json(result);
});

export const updateCartItem: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const { productId, size, quantity, action } = req.body as {
    action?: string;
    productId: string;
    size: string;
    quantity: number;
  };

  if (action !== 'update' && action !== undefined) {
    return res.status(400).json({ success: false, message: "Invalid cart action. Use 'update'" });
  }

  const result = await cartSvc.updateCartItemService(userId, productId, size, quantity);
  return res.status(200).json(result);
});

export const removeFromCart: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const { productId, size } = req.params;
  const result = await cartSvc.removeFromCartService(userId, productId, size);
  return res.status(200).json(result);
});
