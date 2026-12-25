import Stripe from 'stripe';
import mongoose, { type FilterQuery } from 'mongoose';
import 'dotenv/config';

import Order from '@/models/order.model.js';
import Cart from '@/models/cart.model.js';
import Product from '@/models/product.model.js';
import type { CreateOrderBody, IOrder, OrderStatus, PaymentMethod } from '@/types/index.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
const SERVER_DELIVERY_FEE = Number(process.env.DELIVERY_FEE) || 10000;
const VALID_ORDER_SORT_FIELDS = ['createdAt', 'totalAmount', 'status'];

interface AvailabilityResult {
  available: boolean;
  productId: string;
  name?: string;
  size?: string;
  quantity?: number;
  price?: number;
  message?: string;
}

export const validateOrderAmounts = (
  availability: AvailabilityResult[],
  body: CreateOrderBody
): { valid: boolean; calculatedSubtotal: number; calculatedTotal: number; deliveryFee: number } => {
  const calculatedSubtotal = availability.reduce((acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0), 0);
  const deliveryFee = SERVER_DELIVERY_FEE;
  const calculatedTotal = calculatedSubtotal + deliveryFee;

  if (Math.abs(calculatedSubtotal - (body.amount ?? 0)) > 1) {
    return { valid: false, calculatedSubtotal, calculatedTotal, deliveryFee };
  }
  if (Math.abs(calculatedTotal - (body.totalAmount ?? 0)) > 1) {
    return { valid: false, calculatedSubtotal, calculatedTotal, deliveryFee };
  }
  return { valid: true, calculatedSubtotal, calculatedTotal, deliveryFee };
};

export const checkProductsAvailability = async (
  products: CreateOrderBody['products']
): Promise<AvailabilityResult[]> => {
  return Promise.all(
    products.map(async (item): Promise<AvailabilityResult> => {
      const product = await Product.findById(item.product);
      if (!product)
        return {
          available: false,
          productId: item.product,
          message: 'Product not found',
        };

      const sizeInventory = product.sizes.find((s) => s.size === item.size);
      if (!sizeInventory)
        return {
          available: false,
          productId: item.product,
          name: product.name,
          message: `Size ${item.size} not available for ${product.name}`,
        };
      if (sizeInventory.quantity < item.quantity)
        return {
          available: false,
          productId: item.product,
          name: product.name,
          message: `Only ${sizeInventory.quantity} items available for ${product.name} in size ${item.size}, requested ${item.quantity}`,
        };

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

export interface OrderPayload {
  products: Array<{
    product: mongoose.Types.ObjectId;
    quantity: number;
    size: string;
  }>;
  amount: number;
  deliveryFee: number;
  totalAmount: number;
}

export const buildOrderPayload = (body: CreateOrderBody, availability: AvailabilityResult[]): OrderPayload => ({
  products: body.products.map((item) => {
    const pid =
      typeof item.product === 'object' && item.product !== null ? (item.product as { _id: string })._id : item.product;
    return {
      product: new mongoose.Types.ObjectId(pid),
      quantity: item.quantity,
      size: item.size,
    };
  }),
  amount: availability.reduce((acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0), 0),
  deliveryFee: body.deliveryFee ?? 0,
  totalAmount:
    availability.reduce((acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0), 0) + (body.deliveryFee ?? 0),
});

export const decrementProductStock = async (orderProducts: IOrder['products']) => {
  await Promise.all(
    orderProducts.map((prod) =>
      Product.findByIdAndUpdate(
        prod.product,
        {
          $inc: {
            'sizes.$[size].quantity': -(prod.quantity ?? 0),
            sold: prod.quantity ?? 0,
          },
        },
        { arrayFilters: [{ 'size.size': prod.size }], new: true }
      )
    )
  );
};

export const clearUserCart = async (userId: string) => {
  await Cart.findOneAndUpdate({ user: userId }, { $set: { products: [] } }, { new: true });
};

export const createStripeCheckoutSession = async (
  savedOrderId: mongoose.Types.ObjectId,
  lineItems: Stripe.Checkout.SessionCreateParams.LineItem[],
  totalAmount: string
) => {
  return stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: lineItems,
    mode: 'payment',
    success_url: `${process.env.ORIGIN}/success?orderId=${savedOrderId}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.ORIGIN}/cart`,
    metadata: { userId: '', totalAmount, orderId: savedOrderId.toString() },
  });
};

export const createCODOrder = async (userId: string, body: CreateOrderBody) => {
  if (!body.products || body.products.length === 0) throw { status: 400, message: 'No products found' };
  if (!body.products.every((p) => Number.isInteger(p.quantity) && p.quantity >= 1))
    throw {
      status: 400,
      message: 'Each product quantity must be a positive integer',
    };

  const availability = await checkProductsAvailability(body.products);
  const unavailable = availability.filter((p) => !p.available);
  if (unavailable.length > 0)
    throw {
      status: 400,
      message: 'Some products are not available',
      unavailableProducts: unavailable,
    };

  const validated = validateOrderAmounts(availability, body);
  if (!validated.valid) throw { status: 400, message: 'Amount validation failed', ...validated };

  const payload = buildOrderPayload(body, availability);

  const order = new Order({
    user: userId,
    products: payload.products,
    amount: validated.calculatedSubtotal,
    deliveryFee: validated.deliveryFee,
    totalAmount: validated.calculatedTotal,
    deliveryData: body.deliveryData,
    paymentMethod: body.paymentMethod,
    payment: false,
    status: 'Placed',
  });

  const decrementedItems: OrderPayload['products'] = [];
  for (const item of payload.products) {
    const updatedProduct = await Product.findOneAndUpdate(
      {
        _id: item.product,
        sizes: { $elemMatch: { size: item.size, quantity: { $gte: item.quantity } } },
      },
      {
        $inc: {
          'sizes.$[size].quantity': -item.quantity,
          sold: item.quantity,
        },
      },
      { arrayFilters: [{ 'size.size': item.size }], new: true }
    );

    if (!updatedProduct) {
      await Promise.all(
        decrementedItems.map((prev) =>
          Product.findByIdAndUpdate(
            prev.product,
            {
              $inc: {
                'sizes.$[size].quantity': prev.quantity,
                sold: -prev.quantity,
              },
            },
            { arrayFilters: [{ 'size.size': prev.size }] }
          )
        )
      );
      throw { status: 400, message: 'Some products are no longer available in the requested quantity' };
    }

    decrementedItems.push(item);
  }

  const savedOrder = await order.save();
  await clearUserCart(userId);
  return savedOrder;
};

export const createOnlineOrder = async (userId: string, body: CreateOrderBody) => {
  if (!body.products || body.products.length === 0) throw { status: 400, message: 'No products found' };
  if (!body.products.every((p) => Number.isInteger(p.quantity) && p.quantity >= 1))
    throw {
      status: 400,
      message: 'Each product quantity must be a positive integer',
    };

  const availability = await checkProductsAvailability(body.products);
  const unavailable = availability.filter((p) => !p.available);
  if (unavailable.length > 0)
    throw {
      status: 400,
      message: 'Some products are not available',
      unavailableProducts: unavailable,
    };

  const validated = validateOrderAmounts(availability, body);
  if (!validated.valid) throw { status: 400, message: 'Amount validation failed', ...validated };

  const payload = buildOrderPayload(body, availability);

  const order = new Order({
    user: userId,
    products: payload.products,
    amount: validated.calculatedSubtotal,
    deliveryFee: validated.deliveryFee,
    totalAmount: validated.calculatedTotal,
    deliveryData: body.deliveryData,
    paymentMethod: body.paymentMethod,
    payment: false,
    status: 'Unpaid',
  });

  const savedOrder = await order.save();

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = availability.map((item) => ({
    price_data: {
      currency: 'idr',
      product_data: { name: item.name ?? 'Product' },
      unit_amount: (item.price ?? 0) * 100,
    },
    quantity: item.quantity ?? 1,
  }));
  if (validated.deliveryFee > 0) {
    lineItems.push({
      price_data: {
        currency: 'idr',
        product_data: { name: 'Delivery Fee' },
        unit_amount: validated.deliveryFee * 100,
      },
      quantity: 1,
    });
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: lineItems,
    mode: 'payment',
    success_url: `${process.env.ORIGIN}/success?orderId=${savedOrder._id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.ORIGIN}/cart`,
    metadata: {
      userId: userId.toString(),
      totalAmount: String(validated.calculatedTotal),
      orderId: savedOrder._id.toString(),
    },
  });

  return { order: savedOrder, session };
};

export const verifyStripePayment = async (userId: string, orderId: string, session_id: string) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw { status: 400, message: 'Invalid order ID' };
  }

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  if (order.user.toString() !== userId) {
    throw { status: 403, message: 'Forbidden' };
  }

  if (order.payment === true || order.status === 'Placed') {
    return order;
  }

  const session = await stripe.checkout.sessions.retrieve(session_id);
  if (session.payment_status !== 'paid') throw { status: 400, message: 'Payment not completed or failed' };

  if (session.metadata?.orderId !== orderId) {
    throw { status: 400, message: 'Payment session does not match order' };
  }

  const stripeAmountTotal = (session.amount_total ?? 0) / 100;
  if (Math.abs(stripeAmountTotal - order.totalAmount) > 1)
    throw {
      status: 400,
      message: 'Payment amount does not match order total',
      stripeAmount: stripeAmountTotal,
      orderAmount: order.totalAmount,
    };

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: orderId, payment: false },
    { status: 'Placed', payment: true },
    { new: true }
  );
  if (!updatedOrder) {
    return order;
  }

  await clearUserCart(userId);
  await decrementProductStock(order.products);
  return updatedOrder;
};

export const constructWebhookEvent = (rawBody: string | Buffer, sigHeader: string) => {
  return stripe.webhooks.constructEvent(rawBody, sigHeader, process.env.STRIPE_WEBHOOK_SECRET!);
};

export const handleStripeWebhookEvent = async (event: Stripe.Event) => {
  if (event.type !== 'checkout.session.completed') return { received: true };

  const session = event.data.object;
  const orderId = session.metadata?.orderId;
  if (!orderId) throw { status: 400, message: 'Order ID not found in session metadata' };

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };
  if (order.payment === true || order.status === 'Placed')
    return {
      success: true,
      message: 'Payment already verified via webhook',
      order,
    };

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: orderId, payment: false },
    { status: 'Placed', payment: true },
    { new: true }
  );
  if (!updatedOrder) {
    return {
      success: true,
      message: 'Payment already verified via webhook',
      order,
    };
  }

  await clearUserCart(order.user.toString());
  await decrementProductStock(order.products);
  return {
    success: true,
    message: 'Payment verified via webhook',
    order: updatedOrder,
  };
};

export const getUserOrdersService = async (userId: string) => {
  const orders = await Order.find({ user: userId })
    .populate({
      path: 'products.product',
      select: { name: 1, price: 1, image: { $slice: 1 } },
    })
    .sort({ createdAt: -1 });

  if (!orders || orders.length === 0)
    return {
      success: true,
      message: 'No orders found for this user',
      orders: [],
    };
  return { success: true, count: orders.length, orders };
};

export const getAllOrdersService = async (query: Record<string, unknown>) => {
  const page = Math.max(1, parseInt(query.page as string, 10) || 1);
  const limit = Math.min(Math.max(1, parseInt(query.limit as string, 10) || 10), 100);
  const skip = (page - 1) * limit;

  const filter: FilterQuery<IOrder> = {};
  if (query.status) filter.status = query.status as OrderStatus;
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod as PaymentMethod;
  if (query.payment) filter.payment = query.payment === 'true';
  if (query.userId) filter.user = new mongoose.Types.ObjectId(query.userId as string);

  const sort: Record<string, 1 | -1> = {};
  const sortBy = (query.sortBy as string) || 'createdAt';
  const sanitizedSortBy = VALID_ORDER_SORT_FIELDS.includes(sortBy) ? sortBy : 'createdAt';
  const sortOrder = (query.sortOrder as string) || 'desc';
  sort[sanitizedSortBy] = sortOrder === 'asc' ? 1 : -1;

  const orders = await Order.find(filter)
    .populate({
      path: 'products.product',
      select: { name: 1, price: 1, image: { $slice: 1 } },
    })
    .populate({ path: 'user', select: 'email name' })
    .sort(sort)
    .skip(skip)
    .limit(limit);

  const totalOrders = await Order.countDocuments(filter);
  return {
    success: true,
    total: totalOrders,
    page,
    pages: Math.ceil(totalOrders / limit),
    limit,
    count: orders.length,
    orders,
  };
};

export const getOrderByIdService = async (orderId: string, userId: string, isAdmin: boolean) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw { status: 400, message: 'Invalid order ID' };
  }

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  if (!isAdmin && order.user.toString() !== userId) {
    throw { status: 403, message: 'Forbidden' };
  }
  await order.populate([
    {
      path: 'products.product',
      select: { name: 1, price: 1, image: { $slice: 1 } },
    },
    { path: 'user', select: 'email name' },
  ]);
  
  return order;
};

export const updateOrderStatusService = async (orderId: string, status: OrderStatus) => {
  const validStatuses: OrderStatus[] = [
    'Unpaid',
    'Placed',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
    'Returned',
  ];
  if (!validStatuses.includes(status))
    throw {
      status: 400,
      message: `Status must be one of: ${validStatuses.join(', ')}`,
    };

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  const updatedOrder = await Order.findByIdAndUpdate(orderId, { status }, { new: true }).populate({
    path: 'products.product',
    select: { name: 1, price: 1, image: { $slice: 1 } },
  });
  return updatedOrder;
};
