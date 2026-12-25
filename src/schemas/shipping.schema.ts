import * as z from 'zod';

export const shippingRatesSchema = z
  .object({
    destinationId: z.string().trim().min(1, 'Destination ID is required'),
    weight: z.coerce.number().int().positive('Weight must be a positive integer').optional(),
    products: z
      .array(
        z.object({
          product: z.string().min(1, 'Product ID is required'),
          quantity: z.coerce.number().int().positive('Quantity must be greater than 0'),
        })
      )
      .min(1)
      .optional(),
    courier: z.string().trim().min(1).optional(),
  })
  .refine((data) => data.weight !== undefined || (data.products && data.products.length > 0), {
    message: 'Either weight or products is required',
  });
