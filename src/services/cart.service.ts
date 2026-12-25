import mongoose from 'mongoose';

import Cart from '../models/cart.model.js';
import Product from '../models/product.model.js';

interface AddToCartBody {
  productId: string;
  size: string;
  quantity: number;
}

const getOrCreateCart = async (userId: string) => {
  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = new Cart({ user: userId, products: [] });
    await cart.save();
  }
  return cart;
};

const populateCart = async (userId: string) => {
  return Cart.findOne({ user: userId }).populate({
    path: 'products.product',
    select: 'name price image category subCategory',
  });
};

export const addToCartService = async (userId: string, body: AddToCartBody) => {
  const { productId, size, quantity } = body;
  if (!productId || !size || !quantity)
    throw {
      status: 400,
      message: 'Product ID, size and quantity are required',
    };

  const product = await Product.findById(productId);
  if (!product) throw { status: 404, message: 'Product not found' };

  const sizeObj = product.sizes.find((s) => s.size === size);
  if (!sizeObj) throw { status: 400, message: 'Size not available for this product' };
  if (sizeObj.quantity < quantity) throw { status: 400, message: 'Not enough quantity available' };

  const cart = await getOrCreateCart(userId);
  const existingIndex = cart.products.findIndex((p) => p.product.toString() === productId && p.size === size);
  const existingQty = existingIndex !== -1 ? cart.products[existingIndex].quantity : 0;
  if (sizeObj.quantity < existingQty + quantity) {
    throw { status: 400, message: 'Not enough quantity available' };
  }

  if (existingIndex !== -1) {
    cart.products[existingIndex].quantity += quantity;
  } else {
    cart.products.push({
      product: new mongoose.Types.ObjectId(productId),
      size,
      quantity,
    });
  }
  await cart.save();

  const updatedCart = await populateCart(userId);
  return { success: true, message: 'Product added to cart', cart: updatedCart };
};

export const bulkAddToCartService = async (
  userId: string,
  products: Array<{ productId: string; size: string; quantity: number }>
) => {
  if (!Array.isArray(products) || products.length === 0) throw { status: 400, message: 'Products array is required' };

  const cart = await getOrCreateCart(userId);

  for (const item of products) {
    const { size, quantity, productId } = item;
    const product = await Product.findById(productId);
    if (!product) continue;

    const sizeObj = product.sizes.find((s) => s.size === size);
    const existingIndex = cart.products.findIndex(
      (p) => p.product.toString() === product._id.toString() && p.size === size
    );
    const existingQty = existingIndex !== -1 ? cart.products[existingIndex].quantity : 0;
    if (!sizeObj || sizeObj.quantity < existingQty + quantity) continue;

    if (existingIndex !== -1) {
      cart.products[existingIndex].quantity += quantity;
    } else {
      cart.products.push({ product: product._id, size, quantity });
    }
  }

  await cart.save();
  const updatedCart = await populateCart(userId);
  return {
    success: true,
    message: 'Products added to cart',
    cart: updatedCart,
  };
};

export const getCartService = async (userId: string) => {
  const cart = await Cart.findOne({ user: userId }).populate({
    path: 'products.product',
    select: 'name price image category subCategory',
  });
  if (!cart) return { success: true, cart: { products: [] } };
  return { success: true, cart };
};

export const updateCartItemService = async (userId: string, productId: string, size: string, quantity: number) => {
  if (!productId || !size || quantity === undefined || quantity === null)
    throw {
      status: 400,
      message: 'Product ID, size and quantity are required',
    };

  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw { status: 404, message: 'Cart not found' };

  const productIndex = cart.products.findIndex((p) => p.product.toString() === productId && p.size === size);
  if (productIndex === -1) throw { status: 404, message: 'Product not found in cart' };

  if (quantity <= 0) {
    cart.products.splice(productIndex, 1);
  } else {
    const product = await Product.findById(productId);
    if (!product) throw { status: 404, message: 'Product not found' };

    const sizeObj = product.sizes.find((s) => s.size === size);
    if (!sizeObj || sizeObj.quantity < quantity) throw { status: 400, message: 'Not enough quantity available' };

    cart.products[productIndex].quantity = quantity;
  }

  await cart.save();
  const updatedCart = await populateCart(userId);
  return { success: true, message: 'Cart updated', cart: updatedCart };
};

export const removeFromCartService = async (userId: string, productId: string, size: string) => {
  if (!productId || !size) throw { status: 400, message: 'Product ID and size are required' };

  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw { status: 404, message: 'Cart not found' };

  const productIndex = cart.products.findIndex((p) => p.product.toString() === productId && p.size === size);
  if (productIndex === -1) throw { status: 404, message: 'Product not found in cart' };

  cart.products.splice(productIndex, 1);
  await cart.save();

  const updatedCart = await populateCart(userId);
  return {
    success: true,
    message: 'Product removed from cart',
    cart: updatedCart,
  };
};
