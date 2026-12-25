import type { RequestHandler } from 'express';

import * as productSvc from '../services/product.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const addProduct: RequestHandler = asyncHandler(async (req, res) => {
  const { name, description, price, category, subCategory, sizes } = req.body as any;
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  const product = await productSvc.addProductService(
    {
      name,
      description,
      price: Number(price),
      category,
      subCategory,
      sizes: JSON.parse(sizes),
    },
    files
  );

  return res.status(201).json({ success: true, message: 'Product added', product });
});

export const getAllProducts: RequestHandler = asyncHandler(async (req, res) => {
  const result = await productSvc.getAllProductsService(req.query as Record<string, unknown>);
  return res.status(200).json(result);
});

export const getProductById: RequestHandler = asyncHandler(async (req, res) => {
  const product = await productSvc.getProductByIdService(req.params.id);
  return res.status(200).json({ success: true, message: 'Product found', product });
});

export const updateProduct: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, price, category, subCategory, sizes, existingImages } = req.body as any;
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  const transformedProduct = await productSvc.updateProductService(
    id,
    {
      name,
      description,
      price: price ? Number(price) : undefined,
      category,
      subCategory,
      sizes: sizes ? JSON.parse(sizes) : undefined,
      existingImages,
    },
    files
  );

  return res.status(200).json({
    success: true,
    message: 'Product updated',
    product: transformedProduct,
  });
});

export const deleteProduct: RequestHandler = asyncHandler(async (req, res) => {
  const product = await productSvc.deleteProductService(req.params.id);
  return res.status(200).json({ success: true, message: 'Product deleted', product });
});
