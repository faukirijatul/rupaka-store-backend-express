import mongoose, { type FilterQuery } from 'mongoose';
import 'dotenv/config';

import Order from '../models/order.model.js';
import Cart from '../models/cart.model.js';
import Product from '../models/product.model.js';
import { calculateProductsWeight, resolveSelectedShippingRate, trackWaybill } from './shipping.service.js';
import {
  createSnapTransaction,
  getMidtransTransactionStatus,
  mapMidtransStatus,
  verifyMidtransSignature,
  type MidtransStatusResponse,
} from './midtrans.service.js';
import type { CreateOrderBody, IOrder, IOrderShipping, OrderStatus, PaymentMethod } from '../types/index.js';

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
  body: CreateOrderBody,
  resolvedDeliveryFee?: number
): { valid: boolean; calculatedSubtotal: number; calculatedTotal: number; deliveryFee: number } => {
  const calculatedSubtotal = availability.reduce((acc, item) => acc + (item.price ?? 0) * (item.quantity ?? 0), 0);
  const deliveryFee = resolvedDeliveryFee ?? SERVER_DELIVERY_FEE;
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

  let resolvedShipping: IOrderShipping | undefined;
  if (body.shipping) {
    const totalWeight = await calculateProductsWeight(body.products);
    resolvedShipping = await resolveSelectedShippingRate({
      destinationId: body.shipping.destinationId,
      destinationLabel: body.shipping.destinationLabel,
      courier: body.shipping.courier,
      service: body.shipping.service,
      weight: totalWeight,
    });
  }

  const validated = validateOrderAmounts(availability, body, resolvedShipping?.cost);
  if (!validated.valid) throw { status: 400, message: 'Amount validation failed', ...validated };

  const payload = buildOrderPayload(body, availability);

  const order = new Order({
    user: userId,
    products: payload.products,
    amount: validated.calculatedSubtotal,
    deliveryFee: validated.deliveryFee,
    totalAmount: validated.calculatedTotal,
    deliveryData: body.deliveryData,
    ...(resolvedShipping ? { shipping: resolvedShipping } : {}),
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

const resolveClientUrl = (requestOrigin?: string): string => {
  const allowedOrigins = (process.env.CLIENT_URL || '')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (requestOrigin) {
    try {
      const normalizedOrigin = new URL(requestOrigin).origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        return normalizedOrigin;
      }
    } catch {
      // Ignore malformed Origin/Referer headers and fall back below.
    }
  }

  return (process.env.ORIGIN || allowedOrigins[0] || 'http://localhost:5173').trim().replace(/\/$/, '');
};

export const createOnlineOrder = async (userId: string, body: CreateOrderBody, requestOrigin?: string) => {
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

  let resolvedShipping: IOrderShipping | undefined;
  if (body.shipping) {
    const totalWeight = await calculateProductsWeight(body.products);
    resolvedShipping = await resolveSelectedShippingRate({
      destinationId: body.shipping.destinationId,
      destinationLabel: body.shipping.destinationLabel,
      courier: body.shipping.courier,
      service: body.shipping.service,
      weight: totalWeight,
    });
  }

  const validated = validateOrderAmounts(availability, body, resolvedShipping?.cost);
  if (!validated.valid) throw { status: 400, message: 'Amount validation failed', ...validated };

  const payload = buildOrderPayload(body, availability);

  const order = new Order({
    user: userId,
    products: payload.products,
    amount: validated.calculatedSubtotal,
    deliveryFee: validated.deliveryFee,
    totalAmount: validated.calculatedTotal,
    deliveryData: body.deliveryData,
    ...(resolvedShipping ? { shipping: resolvedShipping } : {}),
    paymentMethod: body.paymentMethod,
    payment: false,
    status: 'Unpaid',
  });

  const savedOrder = await order.save();
  const orderCode = savedOrder._id.toString();

  const items = availability.map((item) => ({
    id: item.productId,
    price: item.price ?? 0,
    quantity: item.quantity ?? 1,
    name: item.name ?? 'Product',
  }));
  if (validated.deliveryFee > 0) {
    items.push({
      id: 'SHIPPING',
      price: validated.deliveryFee,
      quantity: 1,
      name: resolvedShipping
        ? `Shipping (${resolvedShipping.courier.toUpperCase()} ${resolvedShipping.service})`
        : 'Delivery Fee',
    });
  }

  const clientUrl = resolveClientUrl(requestOrigin);

  const snap = await createSnapTransaction({
    orderId: orderCode,
    grossAmount: validated.calculatedTotal,
    items,
    customer: {
      firstName: body.deliveryData.fullName,
      email: body.deliveryData.email,
      phone: body.deliveryData.phone,
    },
    finishUrl: `${clientUrl}/success?orderId=${orderCode}`,
  });

  savedOrder.midtrans = {
    orderCode,
    snapToken: snap.token,
    redirectUrl: snap.redirect_url,
    transactionStatus: 'pending',
  };
  await savedOrder.save();

  return { order: savedOrder, url: snap.redirect_url, token: snap.token };
};

export const checkOrderPaymentStatusService = async (userId: string, orderId: string, isAdmin: boolean) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw { status: 400, message: 'Invalid order ID' };
  }

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  if (!isAdmin && order.user.toString() !== userId) {
    throw { status: 403, message: 'Forbidden' };
  }

  if (order.payment === true || ['Placed', 'Processing', 'Shipped', 'Delivered'].includes(order.status)) {
    return { order, paymentState: 'paid' as const };
  }

  const statusPayload = await getMidtransTransactionStatus(order.midtrans?.orderCode || orderId);
  const paymentState = mapMidtransStatus(statusPayload.transaction_status, statusPayload.fraud_status);

  if (paymentState === 'paid') {
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, payment: false },
      {
        status: 'Placed',
        payment: true,
        'midtrans.transactionId': statusPayload.transaction_id,
        'midtrans.transactionStatus': statusPayload.transaction_status,
        'midtrans.paymentType': statusPayload.payment_type,
      },
      { new: true }
    );
    if (updatedOrder) {
      await clearUserCart(order.user.toString());
      await decrementProductStock(order.products);
      return { order: updatedOrder, paymentState };
    }
    return { order, paymentState };
  }

  if (paymentState === 'failed' && order.status === 'Unpaid') {
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, payment: false },
      {
        status: 'Cancelled',
        'midtrans.transactionId': statusPayload.transaction_id,
        'midtrans.transactionStatus': statusPayload.transaction_status,
        'midtrans.paymentType': statusPayload.payment_type,
      },
      { new: true }
    );
    return { order: updatedOrder ?? order, paymentState };
  }

  const updatedOrder = await Order.findByIdAndUpdate(
    orderId,
    {
      'midtrans.transactionId': statusPayload.transaction_id,
      'midtrans.transactionStatus': statusPayload.transaction_status,
      'midtrans.paymentType': statusPayload.payment_type,
    },
    { new: true }
  );
  return { order: updatedOrder ?? order, paymentState };
};

export const handleMidtransWebhookService = async (payload: MidtransStatusResponse) => {
  if (!verifyMidtransSignature(payload)) {
    throw { status: 403, message: 'Invalid Midtrans signature' };
  }

  const orderId = payload.order_id;
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    throw { status: 400, message: 'Invalid order_id in Midtrans webhook' };
  }

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  const grossAmount = Number(payload.gross_amount);
  if (Number.isFinite(grossAmount) && Math.abs(grossAmount - order.totalAmount) > 1) {
    throw { status: 400, message: 'Payment amount does not match order total' };
  }

  const paymentState = mapMidtransStatus(payload.transaction_status, payload.fraud_status);

  if (order.payment === true) {
    return { success: true, message: 'Payment already verified', order };
  }

  if (paymentState === 'paid') {
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, payment: false },
      {
        status: 'Placed',
        payment: true,
        'midtrans.transactionId': payload.transaction_id,
        'midtrans.transactionStatus': payload.transaction_status,
        'midtrans.paymentType': payload.payment_type,
      },
      { new: true }
    );
    if (!updatedOrder) {
      return { success: true, message: 'Payment already verified', order };
    }
    await clearUserCart(order.user.toString());
    await decrementProductStock(order.products);
    return { success: true, message: 'Payment verified via Midtrans webhook', order: updatedOrder };
  }

  if (paymentState === 'failed' && order.status === 'Unpaid') {
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, payment: false },
      {
        status: 'Cancelled',
        'midtrans.transactionId': payload.transaction_id,
        'midtrans.transactionStatus': payload.transaction_status,
        'midtrans.paymentType': payload.payment_type,
      },
      { new: true }
    );
    return { success: true, message: 'Order marked as cancelled', order: updatedOrder ?? order };
  }

  const updatedOrder = await Order.findByIdAndUpdate(
    orderId,
    {
      'midtrans.transactionId': payload.transaction_id,
      'midtrans.transactionStatus': payload.transaction_status,
      'midtrans.paymentType': payload.payment_type,
    },
    { new: true }
  );
  return { success: true, message: 'Order payment status updated', order: updatedOrder ?? order };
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

export const updateOrderStatusService = async (orderId: string, status: OrderStatus, trackingNumber?: string) => {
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

  const updateData: Record<string, unknown> = { status };
  if (trackingNumber !== undefined) {
    updateData['shipping.trackingNumber'] = trackingNumber.trim();
  }

  const updatedOrder = await Order.findByIdAndUpdate(orderId, updateData, { new: true }).populate({
    path: 'products.product',
    select: { name: 1, price: 1, image: { $slice: 1 } },
  });
  return updatedOrder;
};

export const getOrderTrackingService = async (orderId: string, userId: string, isAdmin: boolean) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw { status: 400, message: 'Invalid order ID' };
  }

  const order = await Order.findById(orderId);
  if (!order) throw { status: 404, message: 'Order not found' };

  if (!isAdmin && order.user.toString() !== userId) {
    throw { status: 403, message: 'Forbidden' };
  }

  const courier = order.shipping?.courier;
  const trackingNumber = order.shipping?.trackingNumber;

  if (!courier || !trackingNumber) {
    throw { status: 400, message: 'Tracking number is not available for this order yet' };
  }

  const tracking = await trackWaybill(courier, trackingNumber);
  return {
    courier,
    trackingNumber,
    tracking,
  };
};
