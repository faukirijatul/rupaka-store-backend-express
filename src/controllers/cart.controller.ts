import type { RequestHandler } from "express";

import * as cartSvc from "../services/cart.services.js";

/* ========================= */
/*   Dispatcher               */
/* ========================= */

export const createCartItem: RequestHandler = async (req, res, next) => {
  const { action } = req.body as { action?: string };

  if (action === "bulk-add") return cartSvc.bulkAddToCart(req, res, next);
  if (action === "add" || action === undefined) return cartSvc.addToCart(req, res, next);

  return res.status(400).json({ success: false, message: "Invalid cart action. Use 'add' or 'bulk-add'" });
};

/* ========================= */
/*   Add to Cart              */
/* ========================= */

export const addToCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const body = req.body as { productId: string; size: string; quantity: number };
    const result = await cartSvc.addToCartService(userId, body);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed add to cart", error: (error as Error).message });
  }
};

export const bulkAddToCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const { products } = req.body as { products: Array<{ productId: string; size: string; quantity: number }> };
    const result = await cartSvc.bulkAddToCartService(userId, products);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to add products to cart", error: (error as Error).message });
  }
};

/* ========================= */
/*   Query / management       */
/* ========================= */

export const getCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const result = await cartSvc.getCartService(userId);
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Get Cart Failed", error: (error as Error).message });
  }
};

export const updateCartItem: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const { productId, size, quantity, action } = req.body as { action?: string; productId: string; size: string; quantity: number };

    if (action !== "update" && action !== undefined) {
      return res.status(400).json({ success: false, message: "Invalid cart action. Use 'update'" });
    }

    const result = await cartSvc.updateCartItemService(userId, productId, size, quantity);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to update cart", error: (error as Error).message });
  }
};

export const removeFromCart: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const { productId, size } = req.params;
    const result = await cartSvc.removeFromCartService(userId, productId, size);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to remove from cart", error: (error as Error).message });
  }
};
