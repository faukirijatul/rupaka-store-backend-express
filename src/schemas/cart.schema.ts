import * as z from 'zod';

const cartItem = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  size: z.string().min(1, 'Size is required'),
  quantity: z.coerce.number().int('Quantity must be an integer').positive('Quantity must be greater than 0'),
});

export const cartItemSchema = cartItem.extend({
  action: z.string().optional(),
});

export const bulkCartSchema = z.object({
  action: z.literal('bulk-add'),
  products: z.array(cartItem).min(1, 'At least one product is required'),
});

export const updateCartSchema = cartItem.extend({
  action: z.string().optional(),
});
