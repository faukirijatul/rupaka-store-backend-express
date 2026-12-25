import * as z from 'zod';
import { deliverySchema } from './place-order.schema.js';

export const orderSchema = z.object({
  paymentMethod: z.enum(['cod', 'online']),
  products: z.array(
    z.object({
      product: z.string().min(1, 'Product ID is required'),
      quantity: z.coerce.number().positive('Quantity must be greater than 0'),
      size: z.string().min(1, 'Size is required'),
    }),
  ).min(1, 'At least one product is required'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  deliveryFee: z.coerce.number().positive('Delivery fee must be greater than 0'),
  totalAmount: z.coerce.number().positive('Total amount must be greater than 0'),
  deliveryData: deliverySchema,
});

export const stripeVerifySchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  session_id: z.string().min(1, 'Session ID is required'),
});

export const orderStatusSchema = z.object({
  status: z.string().min(1, 'Status is required'),
});
