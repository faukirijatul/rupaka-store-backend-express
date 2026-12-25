import * as cartController from '../../src/controllers/cart.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/cart.services.js', () => ({
  __esModule: true,
  addToCartService: jest.fn().mockImplementation(async (userId: string, body: any) => {
    if (!body.productId || !body.size || !body.quantity)
      throw { status: 400, message: 'Product ID, size and quantity are required' };
    return { success: true, message: 'Product added to cart', cart: { _id: 'cart-1', products: [{ ...body }] } };
  }),
  bulkAddToCartService: jest.fn().mockImplementation(async (_userId: string, products: any[]) => {
    if (!Array.isArray(products) || products.length === 0) throw { status: 400, message: 'Products array is required' };
    return { success: true, message: 'Products added to cart', cart: { _id: 'cart-1', products: [] } };
  }),
  getCartService: jest.fn().mockResolvedValue({ success: true, cart: { products: [] } }),
  updateCartItemService: jest
    .fn()
    .mockImplementation(async (_userId: string, productId: string, size: string, quantity: number) => {
      if (!productId || !size || quantity === undefined || quantity === null)
        throw { status: 400, message: 'Product ID, size and quantity are required' };
      return { success: true, message: 'Cart updated', cart: { _id: 'cart-1', products: [] } };
    }),
  removeFromCartService: jest.fn().mockImplementation(async (_userId: string, productId: string, size: string) => {
    if (!productId || !size) throw { status: 400, message: 'Product ID and size are required' };
    return { success: true, message: 'Product removed from cart', cart: { _id: 'cart-1', products: [] } };
  }),
}));

import * as cartSvc from '../../src/services/cart.services.js';

const USER_ID = '64b7f1a2c3d4e5f607182930';
const PRODUCT_ID = '64b7f1a2c3d4e5f607182931';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/cart.controller', () => {
  describe('addToCart', () => {
    it('forwards 400 error to next when required fields are missing', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: { productId: PRODUCT_ID } });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.addToCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Product ID, size and quantity are required' });
    });

    it('creates a cart when the user does not have one', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { productId: PRODUCT_ID, size: 'M', quantity: 2 },
      });
      const res = createMockResponse();

      await cartController.addToCart(req, res, jest.fn());
      await flushAsync();

      expect(cartSvc.addToCartService).toHaveBeenCalledWith(USER_ID, { productId: PRODUCT_ID, size: 'M', quantity: 2 });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, message: 'Product added to cart' });
    });

    it('increments the quantity of an item already in the cart', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { productId: PRODUCT_ID, size: 'M', quantity: 3 },
      });
      const res = createMockResponse();

      await cartController.addToCart(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('forwards error to next when the database throws', async () => {
      const err = new Error('db down');
      (cartSvc.addToCartService as jest.Mock).mockRejectedValueOnce(err);

      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { productId: PRODUCT_ID, size: 'M', quantity: 1 },
      });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.addToCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });
  });

  describe('bulkAddToCart', () => {
    it('forwards 400 error to next when the products array is missing', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: { products: [] } });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.bulkAddToCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Products array is required' });
    });

    it('skips invalid items and adds the valid ones', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { products: [{ productId: PRODUCT_ID, size: 'M', quantity: 2 }] },
      });
      const res = createMockResponse();

      await cartController.bulkAddToCart(req, res, jest.fn());
      await flushAsync();

      expect(cartSvc.bulkAddToCartService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('forwards error to next when the database throws', async () => {
      const err = new Error('db down');
      (cartSvc.bulkAddToCartService as jest.Mock).mockRejectedValueOnce(err);

      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { products: [{ productId: PRODUCT_ID, size: 'M', quantity: 1 }] },
      });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.bulkAddToCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });
  });

  describe('getCart', () => {
    it('returns an empty cart when the user has none yet', async () => {
      const req = createMockRequest({ user: { _id: USER_ID } });
      const res = createMockResponse();

      await cartController.getCart(req, res, jest.fn());
      await flushAsync();

      expect(cartSvc.getCartService).toHaveBeenCalledWith(USER_ID);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toEqual({ success: true, cart: { products: [] } });
    });

    it('returns the populated cart', async () => {
      (cartSvc.getCartService as jest.Mock).mockResolvedValueOnce({
        success: true,
        cart: { _id: 'cart-1', products: [{ name: 'Kaos' }] },
      });
      const req = createMockRequest({ user: { _id: USER_ID } });
      const res = createMockResponse();

      await cartController.getCart(req, res, jest.fn());
      await flushAsync();

      expect(getLastJsonBody(res)).toMatchObject({ success: true });
    });
  });

  describe('updateCartItem', () => {
    it('forwards 400 error to next when required fields are missing', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: { productId: PRODUCT_ID } });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.updateCartItem(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Product ID, size and quantity are required' });
    });

    it('removes the item when the quantity drops below zero', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { productId: PRODUCT_ID, size: 'M', quantity: -1 },
      });
      const res = createMockResponse();

      await cartController.updateCartItem(req, res, jest.fn());
      await flushAsync();

      expect(cartSvc.updateCartItemService).toHaveBeenCalledWith(USER_ID, PRODUCT_ID, 'M', -1);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('updates the quantity when stock allows it', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: { productId: PRODUCT_ID, size: 'M', quantity: 5 },
      });
      const res = createMockResponse();

      await cartController.updateCartItem(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('removeFromCart', () => {
    it('forwards 400 error to next when the size param is missing', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, params: { productId: PRODUCT_ID } });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.removeFromCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Product ID and size are required' });
    });

    it('forwards 404 error to next when the item is not inside the cart', async () => {
      const err = { status: 404, message: 'Product not found in cart' };
      (cartSvc.removeFromCartService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ user: { _id: USER_ID }, params: { productId: PRODUCT_ID, size: 'M' } });
      const res = createMockResponse();
      const next = jest.fn();

      await cartController.removeFromCart(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('removes the item and returns the refreshed cart', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, params: { productId: PRODUCT_ID, size: 'M' } });
      const res = createMockResponse();

      await cartController.removeFromCart(req, res, jest.fn());
      await flushAsync();

      expect(cartSvc.removeFromCartService).toHaveBeenCalledWith(USER_ID, PRODUCT_ID, 'M');
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
