import type { RequestHandler } from "express";

import * as productSvc from "../services/product.services.js";

export const addProduct: RequestHandler = async (req, res) => {
  try {
    const { name, description, price, category, subCategory, sizes } =
      req.body as any;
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
      files,
    );

    return res
      .status(201)
      .json({ success: true, message: "Product added", product });
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Add Product Failed",
        error: (error as Error).message,
      });
  }
};

export const getAllProducts: RequestHandler = async (req, res) => {
  try {
    const result = await productSvc.getAllProductsService(
      req.query as Record<string, unknown>,
    );
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Failed to get all products",
        error: (error as Error).message,
      });
  }
};

export const getProductById: RequestHandler = async (req, res) => {
  try {
    const product = await productSvc.getProductByIdService(req.params.id);
    return res
      .status(200)
      .json({ success: true, message: "Product found", product });
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Server Error",
        error: (error as Error).message,
      });
  }
};

export const updateProduct: RequestHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      price,
      category,
      subCategory,
      sizes,
      existingImages,
    } = req.body as any;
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
      files,
    );

    return res
      .status(200)
      .json({
        success: true,
        message: "Product updated",
        product: transformedProduct,
      });
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Update Product Failed",
        error: (error as Error).message,
      });
  }
};

export const deleteProduct: RequestHandler = async (req, res) => {
  try {
    const product = await productSvc.deleteProductService(req.params.id);
    return res
      .status(200)
      .json({ success: true, message: "Product deleted", product });
  } catch (error: unknown) {
    const err = error as Record<string, unknown>;
    if (typeof err.status === "number") {
      return res
        .status(err.status)
        .json({ success: false, message: err.message as string });
    }
    console.error(error);
    return res
      .status(500)
      .json({
        success: false,
        message: "Delete Product Failed",
        error: (error as Error).message,
      });
  }
};
