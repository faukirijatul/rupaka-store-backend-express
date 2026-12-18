import type { RequestHandler } from "express";

import * as orderSvc from "../services/order.services.js";
import type { CreateOrderBody, VerifyStripeBody } from "../types/index.js";

/* ========================= */
/*   Checkout (COD / Online)  */
/* ========================= */

export const createOrder: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const body = req.body as CreateOrderBody;

    if (!body.paymentMethod) {
      return res.status(400).json({ success: false, message: "paymentMethod is required (cod or online)" });
    }

    if (body.paymentMethod === "cod") {
      const order = await orderSvc.createCODOrder(userId, body);
      return res.status(201).json({ success: true, message: "Order created successfully", order });
    }

    if (body.paymentMethod === "online") {
      const result = await orderSvc.createOnlineOrder(userId, body);
      return res.status(200).json({ success: true, message: "Stripe checkout session created", url: result.session.url });
    }

    return res.status(400).json({ success: false, message: "Invalid paymentMethod. Use 'cod' or 'online'" });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message, ...(error as Record<string, unknown>) });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Create Order Failed", error: (error as Error).message });
  }
};

/* ======================= */
/*   Stripe verification   */
/* ======================= */

export const stripeVerify: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const { orderId, session_id } = req.body as VerifyStripeBody;
    const order = await orderSvc.verifyStripePayment(userId, orderId, session_id);
    return res.status(200).json({ success: true, message: "Payment Verified", order });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message, ...(error as Record<string, unknown>) });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Stripe Verify Failed", error: (error as Error).message });
  }
};

/* ============================== */
/*   Stripe webhook (raw body!)    */
/* ============================== */

export const stripeWebhook: RequestHandler = async (req, res) => {
  const sigHeader = req.headers["stripe-signature"];
  if (!sigHeader) return res.status(400).send("Missing Stripe-Signature header");

  try {
    const event = require("stripe")(process.env.STRIPE_SECRET_KEY as string).webhooks.constructEvent(req.body, sigHeader, process.env.STRIPE_WEBHOOK_SECRET!);
    const result = await orderSvc.handleStripeWebhookEvent(event);
    return res.status(200).json(result);
  } catch (err: unknown) {
    if ((err as { message?: string })?.message?.includes("Webhook Error")) {
      return res.status(400).send(`Webhook Error: ${(err as Error).message}`);
    }
    console.error(err);
    return res.status(500).json({ success: false, message: "Stripe Verify Failed", error: (err as Error).message });
  }
};

/* ========================= */
/*   Query / management       */
/* ========================= */

export const getUserOrders: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const result = await orderSvc.getUserOrdersService(userId);
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to retrieve orders", error: (error as Error).message });
  }
};

export const getAllOrders: RequestHandler = async (req, res) => {
  try {
    const result = await orderSvc.getAllOrdersService(req.query);
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to retrieve orders", error: (error as Error).message });
  }
};

export const getOrderById: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await orderSvc.getOrderByIdService(orderId);
    return res.status(200).json({ success: true, order });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to retrieve order", error: (error as Error).message });
  }
};

export const updateOrderStatus: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body as { status: string };

    if (!orderId) return res.status(400).json({ success: false, message: "Order ID is required" });

    const updatedOrder = await orderSvc.updateOrderStatusService(orderId, status as any);
    return res.status(200).json({ success: true, message: "Order status updated successfully", order: updatedOrder });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to update order status", error: (error as Error).message });
  }
};
