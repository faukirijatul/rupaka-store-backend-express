import type { RequestHandler } from "express";
import type { FilterQuery } from "mongoose";
import mongoose from "mongoose";
import "dotenv/config";

const MAX_LIMIT = 100;

import Stripe from "stripe";

import Order from "../models/order.model.js";
import Cart from "../models/cart.model.js";
import Product from "../models/product.model.js";
import type {
  CreateOrderBody,
  IOrder,
  OrderStatus,
  PaymentMethod,
  VerifyStripeBody,
} from "../types/index.js";

// Gateway Init
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

interface AvailabilityResult {
  available: boolean;
  productId: string;
  name?: string;
  size?: string;
  quantity?: number;
  price?: number;
  message?: string;
}

/**
 * Validates stock/availability for every item in the incoming order.
 * Shared by both the COD and Stripe checkout flows.
 */
const checkProductsAvailability = async (
  products: CreateOrderBody["products"]
): Promise<AvailabilityResult[]> => {
  return Promise.all(
    products.map(async (item): Promise<AvailabilityResult> => {
      const product = await Product.findById(item.product);

      if (!product) {
        return {
          available: false,
          productId: item.product,
          message: "Product not found",
        };
      }

      const sizeInventory = product.sizes.find((s) => s.size === item.size);

      if (!sizeInventory) {
        return {
          available: false,
          productId: item.product,
          name: product.name,
          message: `Size ${item.size} not available for ${product.name}`,
        };
      }

      if (sizeInventory.quantity < item.quantity) {
        return {
          available: false,
          productId: item.product,
          name: product.name,
          message: `Only ${sizeInventory.quantity} items available for ${product.name} in size ${item.size}, requested ${item.quantity}`,
        };
      }

      return {
        available: true,
        productId: item.product,
        name: product.name,
        size: item.size,
        quantity: item.quantity,
        price: product.price,
      };
    })
  );
};

// COD order
export const createOrder: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const body = req.body as CreateOrderBody;

    if (!body.paymentMethod) {
      return res.status(400).json({
        success: false,
        message: "paymentMethod is required (cod or online)",
      });
    }

    if (body.paymentMethod === "cod") {
      // COD logic (same as original createOrder)
      if (!body.products || body.products.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No products found",
        });
      }

      // Validate quantity for each product
      if (!body.products.every((p) => Number.isInteger(p.quantity) && p.quantity >= 1)) {
        return res.status(400).json({
          success: false,
          message: "Each product quantity must be a positive integer",
        });
      }

      const isProductAvailable = await checkProductsAvailability(body.products);

      const unavailableProducts = isProductAvailable.filter((p) => !p.available);
      if (unavailableProducts.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Some products are not available",
          unavailableProducts,
        });
      }

      // Validate total amount from client against server-side calculation
      const calculatedSubtotal = isProductAvailable.reduce(
        (acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0),
        0
      );
      const calculatedTotal =
        calculatedSubtotal + (body.deliveryFee ?? 0);

      if (!Number.isFinite(body.deliveryFee) || body.deliveryFee < 0) {
        return res.status(400).json({
          success: false,
          message: "deliveryFee must be a non-negative number",
        });
      }

      if (Math.abs(calculatedSubtotal - (body.amount ?? 0)) > 1) {
        return res.status(400).json({
          success: false,
          message: "Subtotal does not match calculated amount",
          calculatedAmount: calculatedSubtotal,
          clientAmount: body.amount,
        });
      }

      if (Math.abs(calculatedTotal - (body.totalAmount ?? 0)) > 1) {
        return res.status(400).json({
          success: false,
          message:
            "Total amount does not match calculated amount from products",
          calculatedAmount: calculatedTotal,
          clientAmount: body.totalAmount,
        });
      }

      // Update product quantities and sold count
      await Promise.all(
        isProductAvailable.map(async (item) => {
          await Product.findByIdAndUpdate(
            item.productId,
            {
              $inc: {
                "sizes.$[size].quantity": -(item.quantity ?? 0),
                sold: item.quantity ?? 0,
              },
            },
            {
              arrayFilters: [{ "size.size": item.size }],
              new: true,
            }
          );
        })
      );

      const products = body.products.map((item) => {
        const pid = typeof item.product === 'object' && item.product !== null ? (item.product as { _id: string })._id : item.product;
        return {
          product: new mongoose.Types.ObjectId(pid),
          quantity: item.quantity,
          size: item.size,
        };
      });

      // Create a new order with server-verified amounts
      const order = new Order({
        user: userId,
        products,
        amount: calculatedSubtotal,
        deliveryFee: body.deliveryFee ?? 0,
        totalAmount: calculatedTotal,
        deliveryData: body.deliveryData,
        paymentMethod: body.paymentMethod,
        payment: false,
        status: "Placed",
      });

      const savedOrder = await order.save();

      await Cart.findOneAndUpdate(
        { user: userId },
        { $set: { products: [] } },
        { new: true }
      );

      res.status(201).json({
        success: true,
        message: "Order created successfully",
        order: savedOrder,
      });
    } else if (body.paymentMethod === "online") {
      // Stripe logic (same as original createStripeOrder)
      if (!body.products || body.products.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No products found",
        });
      }

      // Validate quantity for each product
      if (!body.products.every((p) => Number.isInteger(p.quantity) && p.quantity >= 1)) {
        return res.status(400).json({
          success: false,
          message: "Each product quantity must be a positive integer",
        });
      }

      const isProductAvailable = await checkProductsAvailability(body.products);

      const unavailableProducts = isProductAvailable.filter((p) => !p.available);
      if (unavailableProducts.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Some products are not available",
          unavailableProducts,
        });
      }

      // Validate total amount from client against server-side calculation
      const calculatedSubtotal = isProductAvailable.reduce(
        (acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0),
        0
      );
      const calculatedTotal =
        calculatedSubtotal + (body.deliveryFee ?? 0);

      if (!Number.isFinite(body.deliveryFee) || body.deliveryFee < 0) {
        return res.status(400).json({
          success: false,
          message: "deliveryFee must be a non-negative number",
        });
      }

      if (Math.abs(calculatedSubtotal - (body.amount ?? 0)) > 1) {
        return res.status(400).json({
          success: false,
          message: "Subtotal does not match calculated amount",
          calculatedAmount: calculatedSubtotal,
          clientAmount: body.amount,
        });
      }

      if (Math.abs(calculatedTotal - (body.totalAmount ?? 0)) > 1) {
        return res.status(400).json({
          success: false,
          message:
            "Total amount does not match calculated amount from products",
          calculatedAmount: calculatedTotal,
          clientAmount: body.totalAmount,
        });
      }

      const products = body.products.map((item) => {
        const pid = typeof item.product === 'object' && item.product !== null ? (item.product as { _id: string })._id : item.product;
        return {
          product: new mongoose.Types.ObjectId(pid),
          quantity: item.quantity,
          size: item.size,
        };
      });

      // Create a new order with server-verified amounts
      const order = new Order({
        user: userId,
        products,
        amount: calculatedSubtotal,
        deliveryFee: body.deliveryFee ?? 0,
        totalAmount: calculatedTotal,
        deliveryData: body.deliveryData,
        paymentMethod: body.paymentMethod,
        payment: false,
        status: "Unpaid",
      });

      const savedOrder = await order.save();

      // Calculate total amount for Stripe
      const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
        isProductAvailable.map((item) => ({
          price_data: {
            currency: "idr",
            product_data: {
              name: item.name ?? "Product",
            },
            unit_amount: (item.price ?? 0) * 100,
          },
          quantity: item.quantity ?? 1,
        }));

      if (body.deliveryFee && body.deliveryFee > 0) {
        lineItems.push({
          price_data: {
            currency: "idr",
            product_data: {
              name: "Delivery Fee",
            },
            unit_amount: body.deliveryFee * 100,
          },
          quantity: 1,
        });
      }

      // Create Stripe Checkout Session
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: lineItems,
        mode: "payment",
        success_url: `${process.env.ORIGIN}/success?orderId=${savedOrder._id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.ORIGIN}/cart`,
        metadata: {
          userId: userId.toString(),
          totalAmount: String(body.totalAmount),
          orderId: savedOrder._id.toString(),
        },
      });

      res.status(200).json({
        success: true,
        message: "Stripe checkout session created",
        url: session.url,
      });
    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid paymentMethod. Use 'cod' or 'online'",
      });
    }
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Create Order Failed",
      error: (error as Error).message,
    });
  }
};

// Stripe
export const createStripeOrder: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const body = req.body as CreateOrderBody;

    if (body.paymentMethod !== "online") {
      return res.status(400).json({
        success: false,
        message:
          "This endpoint is only for Online payments. Please use the appropriate endpoint for other payment methods.",
      });
    }

    if (!body.products || body.products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No products found",
      });
    }

    const isProductAvailable = await checkProductsAvailability(body.products);

    const unavailableProducts = isProductAvailable.filter((p) => !p.available);
    if (unavailableProducts.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some products are not available",
        unavailableProducts,
      });
    }

      // Validate total amount from client against server-side calculation
      const calculatedSubtotal = isProductAvailable.reduce(
        (acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0),
        0
      );
      const calculatedTotal =
        calculatedSubtotal + (body.deliveryFee ?? 0);

      if (!Number.isFinite(body.deliveryFee) || body.deliveryFee < 0) {
        return res.status(400).json({
          success: false,
          message: "deliveryFee must be a non-negative number",
        });
      }

      if (Math.abs(calculatedSubtotal - (body.amount ?? 0)) > 1) {
        return res.status(400).json({
          success: false,
          message: "Subtotal does not match calculated amount",
          calculatedAmount: calculatedSubtotal,
          clientAmount: body.amount,
        });
      }

      if (Math.abs(calculatedTotal - (body.totalAmount ?? 0)) > 1) {
      return res.status(400).json({
        success: false,
        message:
          "Total amount does not match calculated amount from products",
        calculatedAmount: calculatedTotal,
        clientAmount: body.totalAmount,
      });
    }

    const products = body.products.map((item) => {
      const pid = typeof item.product === 'object' && item.product !== null ? (item.product as { _id: string })._id : item.product;
      return {
        product: new mongoose.Types.ObjectId(pid),
        quantity: item.quantity,
        size: item.size,
      };
    });

    // Create a new order with server-verified amounts
    const order = new Order({
      user: userId,
      products,
      amount: calculatedSubtotal,
      deliveryFee: body.deliveryFee ?? 0,
      totalAmount: calculatedTotal,
      deliveryData: body.deliveryData,
      paymentMethod: body.paymentMethod,
      payment: false,
      status: "Unpaid",
    });

    const savedOrder = await order.save();

    // Calculate total amount for Stripe
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
      isProductAvailable.map((item) => ({
        price_data: {
          currency: "idr",
          product_data: {
            name: item.name ?? "Product",
          },
          unit_amount: (item.price ?? 0) * 100,
        },
        quantity: item.quantity ?? 1,
      }));

    if (body.deliveryFee && body.deliveryFee > 0) {
      lineItems.push({
        price_data: {
          currency: "idr",
          product_data: {
            name: "Delivery Fee",
          },
          unit_amount: body.deliveryFee * 100,
        },
        quantity: 1,
      });
    }

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: "payment",
      success_url: `${process.env.ORIGIN}/success?orderId=${savedOrder._id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.ORIGIN}/cart`,
      metadata: {
        userId: userId.toString(),
        totalAmount: String(body.totalAmount),
        orderId: savedOrder._id.toString(),
      },
    });

    res.status(200).json({
      success: true,
      message: "Stripe checkout session created",
      url: session.url,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Create Stripe Order Failed",
      error: (error as Error).message,
    });
  }
};

export const stripeVerify: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const { orderId, session_id } = req.body as VerifyStripeBody;

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.payment_status !== "paid") {
      return res.status(400).json({
        success: false,
        message: "Payment not completed or failed",
      });
    }

    // Validate amount: Stripe amount_total is in cents, our order.totalAmount is in IDR base units
    const stripeAmountTotal = (session.amount_total ?? 0) / 100;
    if (Math.abs(stripeAmountTotal - order.totalAmount) > 1) {
      return res.status(400).json({
        success: false,
        message: "Payment amount does not match order total",
        stripeAmount: stripeAmountTotal,
        orderAmount: order.totalAmount,
      });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      orderId,
      { status: "Placed", payment: true },
      { new: true }
    );

    await Cart.findOneAndUpdate(
      { user: userId },
      { $set: { products: [] } },
      { new: true }
    );

    // Decrement stock for all products in the order
    const orderProducts = order.products || [];
    await Promise.all(
      orderProducts.map((prod) =>
        Product.findByIdAndUpdate(
          prod.product,
          {
            $inc: {
              "sizes.$[size].quantity": -(prod.quantity ?? 0),
              sold: prod.quantity ?? 0,
            },
          },
          { arrayFilters: [{ "size.size": prod.size }], new: true }
        )
      )
    );

    res.status(200).json({
      success: true,
      message: "Payment Verified",
      order: updatedOrder,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Strype Verify Failed",
      error: (error as Error).message,
    });
  }
};

// Stripe Webhook Handler
export const stripeWebhook: RequestHandler = async (req, res) => {
  const sigHeader = req.headers["Stripe-Signature"];
  if (!sigHeader) {
    return res.status(400).send("Missing Stripe-Signature header");
  }

  try {
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sigHeader,
        process.env.STRIPE_WEBHOOK_SECRET!
      );
    } catch (err) {
      console.error(`Webhook signature verification failed: ${(err as Error).message}`);
      return res.status(400).send(`Webhook Error: ${(err as Error).message}`);
    }

    // Idempotency: only process each order once
    if (event.type !== "checkout.session.completed") {
      return res.status(200).json({ received: true });
    }

    const session = event.data.object;

    // Get the orderId from session metadata
    const orderId = session.metadata?.orderId;

    if (!orderId) {
      return res.status(400).send("Order ID not found in session metadata");
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).send("Order not found");
    }

    // Skip processing if the order has already been paid/placed
    if (order.payment === true || order.status === "Placed") {
      return res.status(200).json({
        success: true,
        message: "Payment already verified via webhook",
        order,
      });
    }

    // Mark order as paid and placed
    const updatedOrder = await Order.findByIdAndUpdate(
      orderId,
      { status: "Placed", payment: true },
      { new: true }
    );

    // Clear the user's cart
    await Cart.findOneAndUpdate(
      { user: order.user },
      { $set: { products: [] } },
      { new: true }
    );

    // Decrement stock for all products in the order
    const orderProducts = order.products || [];
    await Promise.all(
      orderProducts.map((prod) =>
        Product.findByIdAndUpdate(
          prod.product,
          {
            $inc: {
              "sizes.$[size].quantity": -(prod.quantity ?? 0),
              sold: prod.quantity ?? 0,
            },
          },
          { arrayFilters: [{ "size.size": prod.size }], new: true }
        )
      )
    );

    return res.status(200).json({
      success: true,
      message: "Payment verified via webhook",
      order: updatedOrder,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Stripe Verify Failed",
      error: (error as Error).message,
    });
  }
};

// Get all orders for the logged-in user
export const getUserOrders: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;

    const orders = await Order.find({ user: userId })
      .populate({
        path: "products.product",
        select: {
          name: 1,
          price: 1,
          image: { $slice: 1 },
        },
      })
      .sort({ createdAt: -1 });

    if (!orders || orders.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No orders found for this user",
        orders: [],
      });
    }

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve orders",
      error: (error as Error).message,
    });
  }
};

// get all orders
export const getAllOrders: RequestHandler = async (req, res) => {
  try {
    // pagination parameters
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit as string, 10) || 10), MAX_LIMIT);
    const skip = (page - 1) * limit;

    // filter parameters
    const filter: FilterQuery<IOrder> = {};

    const statusQuery = req.query.status as string | undefined;
    if (statusQuery) filter.status = statusQuery as OrderStatus;

    const paymentMethodQuery = req.query.paymentMethod as string | undefined;
    if (paymentMethodQuery) {
      filter.paymentMethod = paymentMethodQuery as PaymentMethod;
    }

    const paymentQuery = req.query.payment as string | undefined;
    if (paymentQuery) filter.payment = paymentQuery === "true";

    const userIdQuery = req.query.userId as string | undefined;
    if (userIdQuery) filter.user = new mongoose.Types.ObjectId(userIdQuery);

    // sort parameters
    const sort: Record<string, 1 | -1> = {};
    const sortBy = (req.query.sortBy as string) || "createdAt";
    const sortOrder = (req.query.sortOrder as string) || "desc";
    sort[sortBy] = sortOrder === "asc" ? 1 : -1;

    const orders = await Order.find(filter)
      .populate({
        path: "products.product",
        select: {
          name: 1,
          price: 1,
          image: { $slice: 1 },
        },
      })
      .populate({
        path: "user",
        select: "email name",
      })
      .sort(sort)
      .skip(skip)
      .limit(limit);

    const totalOrders = await Order.countDocuments(filter);

    res.status(200).json({
      success: true,
      total: totalOrders,
      page,
      pages: Math.ceil(totalOrders / limit),
      limit,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve orders",
      error: (error as Error).message,
    });
  }
};

export const getOrderById: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findById(orderId)
      .populate({
        path: "products.product",
        select: {
          name: 1,
          price: 1,
          image: { $slice: 1 },
        },
      })
      .populate({
        path: "user",
        select: "email name",
      });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve order",
      error: (error as Error).message,
    });
  }
};

export const updateOrderStatus: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body as { status: OrderStatus };

    // Valid status values
    const validStatuses: OrderStatus[] = [
      "Unpaid",
      "Placed",
      "Processing",
      "Shipped",
      "Delivered",
      "Cancelled",
      "Returned",
    ];

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Order ID is required",
      });
    }

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${validStatuses.join(", ")}`,
      });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // Update status
    const updatedOrder = await Order.findByIdAndUpdate(
      orderId,
      { status },
      { new: true }
    ).populate({
      path: "products.product",
      select: {
        name: 1,
        price: 1,
        image: { $slice: 1 },
      },
    });

    res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      order: updatedOrder,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: "Failed to update order status",
      error: (error as Error).message,
    });
  }
};


