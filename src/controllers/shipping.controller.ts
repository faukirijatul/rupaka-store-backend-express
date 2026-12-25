import type { RequestHandler } from 'express';

import * as shippingSvc from '../services/shipping.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const getDestinations: RequestHandler = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const limit = req.query.limit !== undefined ? Number(req.query.limit) : 10;
  const offset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

  const destinations = await shippingSvc.searchDestinations(search, limit, offset);
  return res.status(200).json({
    success: true,
    destinations,
  });
});

export const getShippingRates: RequestHandler = asyncHandler(async (req, res) => {
  const body = req.body as {
    destinationId: string;
    weight?: number;
    products?: Array<{ product: string; quantity: number }>;
    courier?: string;
  };

  const weight =
    body.weight !== undefined ? body.weight : await shippingSvc.calculateProductsWeight(body.products ?? []);

  const result = await shippingSvc.calculateShippingRates({
    destinationId: body.destinationId,
    weight,
    courier: body.courier,
  });

  return res.status(200).json({
    success: true,
    ...result,
  });
});
