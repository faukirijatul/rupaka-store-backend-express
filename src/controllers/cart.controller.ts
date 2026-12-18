import type { RequestHandler } from "express";

import * as cartSvc from "../services/cart.services.js";

export const createCartItem: RequestHandler = async (req, res, next) => {
  const { action } = req.body as { action?: string };

  if (action === "bulk-add") return bulkAddToCart(req, res, next);
  if (action === "add" || action === undefined)
    return addToCart(req, res, next);

  return res
    .status(400)
    .json({
      success: false,
      message: "Invalid cart action. Use 'add' or 'bulk-add'",
    });
};

export const addToCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id.toString();
    const body = req.body as {
      productId: string;
      size: string;
      quantity: number;
    };
    const result = await cartSvc.addToCartService(userId, body);
    return res.status(200).json(result);
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Failed add to cart",
        error: (error as Error).message,
      });
  }
};

export const bulkAddToCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id.toString();
    const { products } = req.body as {
      products: Array<{ productId: string; size: string; quantity: number }>;
    };
    const result = await cartSvc.bulkAddToCartService(userId, products);
    return res.status(200).json(result);
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Failed to add products to cart",
        error: (error as Error).message,
      });
  }
};

export const getCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id.toString();
    const result = await cartSvc.getCartService(userId);
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Get Cart Failed",
        error: (error as Error).message,
      });
  }
};

export const updateCartItem: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id.toString();
    const { productId, size, quantity, action } = req.body as {
      action?: string;
      productId: string;
      size: string;
      quantity: number;
    };

    if (action !== "update" && action !== undefined) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid cart action. Use 'update'" });
    }

    const result = await cartSvc.updateCartItemService(
      userId,
      productId,
      size,
      quantity,
    );
    return res.status(200).json(result);
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Failed to update cart",
        error: (error as Error).message,
      });
  }
};

export const removeFromCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id.toString();
    const { productId, size } = req.params;
    const result = await cartSvc.removeFromCartService(userId, productId, size);
    return res.status(200).json(result);
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Failed to remove from cart",
        error: (error as Error).message,
      });
  }
};
