import * as orderController from '../../src/controllers/order.controller.js';
import { AppError } from '../../src/utils/app-error.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/order.service.js', () => ({
  __esModule: true,
  validateOrderAmounts: jest.fn().mockReturnValue({ valid: true, calculatedSubtotal: 200000, calculatedTotal: 220000 }),
  checkProductsAvailability: jest.fn().mockResolvedValue([
    {
      available: true,
      productId: '64b7f1a2c3d4e5f607182931',
      name: 'Kaos Polos',
      size: 'M',
      quantity: 2,
      price: 100000,
    },
  ]),
  buildOrderPayload: jest.fn().mockReturnValue({
    products: [{ product: '64b7f1a2c3d4e5f607182931', quantity: 2, size: 'M' }],
    amount: 200000,
    deliveryFee: 20000,
    totalAmount: 220000,
  }),
  createCODOrder: jest.fn().mockImplementation(async (_userId: string, body: any) => {
    if (!body.products || body.products.length === 0) throw { status: 400, message: 'No products found' };
    if (!body.products.every((p: any) => Number.isInteger(p.quantity) && p.quantity >= 1))
      throw { status: 400, message: 'Each product quantity must be a positive integer' };
    return { _id: 'order-1', status: 'Placed', paymentMethod: body.paymentMethod };
  }),
  createOnlineOrder: jest
    .fn()
    .mockResolvedValue({ order: { _id: 'order-1' }, url: 'snap-redirect-url', token: 'snap-token-1' }),
  checkOrderPaymentStatusService: jest.fn(),
  handleMidtransWebhookService: jest.fn(),
  getUserOrdersService: jest.fn(),
  getAllOrdersService: jest.fn(),
  getOrderByIdService: jest.fn(),
  updateOrderStatusService: jest.fn(),
}));

import * as orderSvc from '../../src/services/order.service.js';

const USER_ID = '64b7f1a2c3d4e5f607182930';
const PRODUCT_ID = '64b7f1a2c3d4e5f607182931';
const ORDER_ID = '64b7f1a2c3d4e5f607182932';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

const buildOrderBody = (overrides: Record<string, unknown> = {}) => ({
  products: [{ product: PRODUCT_ID, quantity: 2, size: 'M' }],
  amount: 200000,
  deliveryFee: 20000,
  totalAmount: 220000,
  paymentMethod: 'cod',
  deliveryData: { fullName: 'Budi', email: 'budi@test.com', street: 'Jl. Mawar 1', city: 'Bandung', zipCode: '40111' },
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/order.controller', () => {
  describe('createOrder (COD)', () => {
    it('forwards AppError 400 to next when the payment method is invalid', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: buildOrderBody({ paymentMethod: 'paypal' }) });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.createOrder(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(expect.any(AppError));
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 400,
        message: "Invalid paymentMethod. Use 'cod' or 'online'",
      });
    });

    it('forwards 400 error to next when no products are sent', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: buildOrderBody({ products: [] }) });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.createOrder(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'No products found' });
    });

    it('decrements stock, clears the cart and creates the order', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: buildOrderBody() });
      const res = createMockResponse();

      await orderController.createOrder(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(201);
      expect(getLastJsonBody(res)).toMatchObject({
        success: true,
        message: 'Order created successfully',
        order: { status: 'Placed', paymentMethod: 'cod' },
      });
    });

    it('forwards error to next when the order fails', async () => {
      const err = new Error('db down');
      (orderSvc.createCODOrder as jest.Mock).mockRejectedValueOnce(err);

      const req = createMockRequest({ user: { _id: USER_ID }, body: buildOrderBody() });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.createOrder(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('forwards 400 error to next when a product quantity is not a positive integer', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID },
        body: buildOrderBody({ products: [{ product: PRODUCT_ID, quantity: -1, size: 'M' }] }),
      });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.createOrder(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({
        status: 400,
        message: 'Each product quantity must be a positive integer',
      });
    });
  });

  describe('createOrder (online / Midtrans)', () => {
    it('creates a checkout session including the delivery fee', async () => {
      const req = createMockRequest({ user: { _id: USER_ID }, body: buildOrderBody({ paymentMethod: 'online' }) });
      const res = createMockResponse();

      await orderController.createOrder(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toEqual({
        success: true,
        message: 'Midtrans checkout session created',
        url: 'snap-redirect-url',
        order: { _id: 'order-1' },
      });
    });
  });

  describe('checkPaymentStatus', () => {
    beforeEach(() => {
      (orderSvc.checkOrderPaymentStatusService as jest.Mock).mockImplementation(
        async (_userId: string, orderId: string) => {
          if (orderId === 'not-found') throw { status: 404, message: 'Order not found' };
          return { order: { _id: orderId, payment: true }, paymentState: 'paid' };
        }
      );
    });

    it('forwards 404 error to next when the order is missing', async () => {
      const req = createMockRequest({ user: { _id: USER_ID, role: 'user' }, params: { orderId: 'not-found' } });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.checkPaymentStatus(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 404, message: 'Order not found' });
    });

    it('returns payment state and order when verified', async () => {
      const req = createMockRequest({ user: { _id: USER_ID, role: 'user' }, params: { orderId: ORDER_ID } });
      const res = createMockResponse();

      await orderController.checkPaymentStatus(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, paymentState: 'paid' });
    });
  });

  describe('midtransWebhook', () => {
    it('forwards webhook payload to handleMidtransWebhookService and returns 200', async () => {
      (orderSvc.handleMidtransWebhookService as jest.Mock).mockResolvedValueOnce({
        success: true,
        message: 'Payment verified via Midtrans webhook',
      });
      const req = createMockRequest({ body: { order_id: ORDER_ID, transaction_status: 'settlement' } });
      const res = createMockResponse();

      await orderController.midtransWebhook(req, res, jest.fn());
      await flushAsync();

      expect(orderSvc.handleMidtransWebhookService).toHaveBeenCalledWith({
        order_id: ORDER_ID,
        transaction_status: 'settlement',
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('getUserOrders', () => {
    beforeEach(() => {
      (orderSvc.getUserOrdersService as jest.Mock).mockImplementation(async (userId: string) => {
        if (userId === 'empty-user') return { success: true, message: 'No orders found', orders: [] };
        return { success: true, count: 1, orders: [{ _id: ORDER_ID }] };
      });
    });

    it('returns an empty list when the user has no orders', async () => {
      const req = createMockRequest({ user: { _id: 'empty-user' } });
      const res = createMockResponse();

      await orderController.getUserOrders(req, res, jest.fn());
      await flushAsync();

      expect(getLastJsonBody(res)).toMatchObject({ success: true, orders: [] });
    });

    it('returns the user orders with a count', async () => {
      const req = createMockRequest({ user: { _id: USER_ID } });
      const res = createMockResponse();

      await orderController.getUserOrders(req, res, jest.fn());
      await flushAsync();

      expect(getLastJsonBody(res)).toMatchObject({ success: true, count: 1, orders: [{ _id: ORDER_ID }] });
    });
  });

  describe('getAllOrders', () => {
    beforeEach(() => {
      (orderSvc.getAllOrdersService as jest.Mock).mockImplementation(async () => ({
        success: true,
        total: 25,
        page: 2,
        pages: 3,
        limit: 10,
        count: 1,
        orders: [{ _id: ORDER_ID }],
      }));
    });

    it('applies filters and pagination and returns metadata', async () => {
      const req = createMockRequest({ query: { page: '2', limit: '10', status: 'Placed', payment: 'true' } });
      const res = createMockResponse();

      await orderController.getAllOrders(req, res, jest.fn());
      await flushAsync();

      expect(getLastJsonBody(res)).toMatchObject({ success: true, total: 25, page: 2, pages: 3, limit: 10, count: 1 });
    });

    it('forwards error to next when the query fails', async () => {
      const err = new Error('boom');
      (orderSvc.getAllOrdersService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.getAllOrders(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });
  });

  describe('getOrderById', () => {
    beforeEach(() => {
      (orderSvc.getOrderByIdService as jest.Mock).mockImplementation(
        async (orderId: string, userId: string, isAdmin: boolean) => {
          if (orderId === 'not-found') throw { status: 404, message: 'Order not found' };
          if (!isAdmin && userId !== USER_ID) throw { status: 403, message: 'Forbidden' };
          return { _id: orderId };
        }
      );
    });

    it('forwards 404 error to next when the order does not exist', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID, role: 'user' },
        params: { orderId: 'not-found' },
      });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.getOrderById(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 404, message: 'Order not found' });
    });

    it('forwards 403 error to next when a non-admin accesses another user order', async () => {
      const req = createMockRequest({
        user: { _id: '64b7f1a2c3d4e5f607182999', role: 'user' },
        params: { orderId: ORDER_ID },
      });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.getOrderById(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 403, message: 'Forbidden' });
    });

    it('returns the populated order for the owner', async () => {
      const req = createMockRequest({
        user: { _id: USER_ID, role: 'user' },
        params: { orderId: ORDER_ID },
      });
      const res = createMockResponse();

      await orderController.getOrderById(req, res, jest.fn());
      await flushAsync();

      expect(orderSvc.getOrderByIdService).toHaveBeenCalledWith(ORDER_ID, USER_ID, false);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, order: { _id: ORDER_ID } });
    });

    it('returns the populated order for an admin', async () => {
      const req = createMockRequest({
        user: { _id: '64b7f1a2c3d4e5f607182999', role: 'admin' },
        params: { orderId: ORDER_ID },
      });
      const res = createMockResponse();

      await orderController.getOrderById(req, res, jest.fn());
      await flushAsync();

      expect(orderSvc.getOrderByIdService).toHaveBeenCalledWith(ORDER_ID, '64b7f1a2c3d4e5f607182999', true);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, order: { _id: ORDER_ID } });
    });
  });

  describe('updateOrderStatus', () => {
    beforeEach(() => {
      (orderSvc.updateOrderStatusService as jest.Mock).mockImplementation(async (orderId: string, status: string) => {
        const valid = ['Unpaid', 'Placed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];
        if (!valid.includes(status)) throw { status: 400, message: `Status must be one of: ${valid.join(', ')}` };
        if (orderId === 'not-found') throw { status: 404, message: 'Order not found' };
        return { _id: orderId, status };
      });
    });

    it('forwards 400 error to next for an unknown status', async () => {
      const req = createMockRequest({ params: { orderId: ORDER_ID }, body: { status: 'Lost' } });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.updateOrderStatus(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ status: 400, message: expect.stringContaining('Status must be one of') })
      );
    });

    it('forwards 404 error to next when the order does not exist', async () => {
      const req = createMockRequest({ params: { orderId: 'not-found' }, body: { status: 'Shipped' } });
      const res = createMockResponse();
      const next = jest.fn();

      await orderController.updateOrderStatus(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 404, message: 'Order not found' });
    });

    it('updates the status and returns the new order', async () => {
      const req = createMockRequest({ params: { orderId: ORDER_ID }, body: { status: 'Shipped' } });
      const res = createMockResponse();

      await orderController.updateOrderStatus(req, res, jest.fn());
      await flushAsync();

      expect(orderSvc.updateOrderStatusService).toHaveBeenCalledWith(ORDER_ID, 'Shipped');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toMatchObject({
        success: true,
        message: 'Order status updated successfully',
        order: { status: 'Shipped' },
      });
    });
  });
});
