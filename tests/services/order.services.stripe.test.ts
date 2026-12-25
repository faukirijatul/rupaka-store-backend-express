const mockSessionRetrieve = jest.fn();

jest.mock('stripe', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    checkout: {
      sessions: {
        retrieve: mockSessionRetrieve,
      },
    },
  })),
}));

jest.mock('../../src/models/order.model.js', () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../../src/models/cart.model.js', () => ({
  __esModule: true,
  default: {
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../../src/models/product.model.js', () => ({
  __esModule: true,
  default: {
    findByIdAndUpdate: jest.fn(),
  },
}));

import Order from '../../src/models/order.model.js';
import Cart from '../../src/models/cart.model.js';
import Product from '../../src/models/product.model.js';
import { verifyStripePayment, handleStripeWebhookEvent } from '../../src/services/order.services.js';

const USER_ID = '64b7f1a2c3d4e5f607182930';
const OTHER_USER_ID = '64b7f1a2c3d4e5f607182999';
const ORDER_ID = '64b7f1a2c3d4e5f607182932';
const PRODUCT_ID = '64b7f1a2c3d4e5f607182931';

const buildOrderDoc = (overrides: Record<string, unknown> = {}) => ({
  _id: ORDER_ID,
  user: { toString: () => USER_ID },
  products: [{ product: PRODUCT_ID, size: 'M', quantity: 2 }],
  totalAmount: 220000,
  payment: false,
  status: 'Unpaid',
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('services/order.services (Stripe verification & webhook)', () => {
  describe('verifyStripePayment', () => {
    it('throws 400 for an invalid orderId format', async () => {
      await expect(verifyStripePayment(USER_ID, 'not-an-id', 'sess_1')).rejects.toMatchObject({
        status: 400,
        message: 'Invalid order ID',
      });
    });

    it('throws 403 when caller is not the order owner', async () => {
      (Order.findById as jest.Mock).mockResolvedValueOnce(buildOrderDoc());

      await expect(verifyStripePayment(OTHER_USER_ID, ORDER_ID, 'sess_1')).rejects.toMatchObject({
        status: 403,
        message: 'Forbidden',
      });
      expect(mockSessionRetrieve).not.toHaveBeenCalled();
    });

    it('returns existing order immediately when already paid (idempotent)', async () => {
      const paidOrder = buildOrderDoc({ payment: true, status: 'Placed' });
      (Order.findById as jest.Mock).mockResolvedValueOnce(paidOrder);

      const result = await verifyStripePayment(USER_ID, ORDER_ID, 'sess_1');

      expect(result).toBe(paidOrder);
      expect(mockSessionRetrieve).not.toHaveBeenCalled();
      expect(Cart.findOneAndUpdate).not.toHaveBeenCalled();
      expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('throws 400 when session metadata orderId does not match', async () => {
      (Order.findById as jest.Mock).mockResolvedValueOnce(buildOrderDoc());
      mockSessionRetrieve.mockResolvedValueOnce({
        payment_status: 'paid',
        amount_total: 22000000,
        metadata: { orderId: '64b7f1a2c3d4e5f607182988' },
      });

      await expect(verifyStripePayment(USER_ID, ORDER_ID, 'sess_other')).rejects.toMatchObject({
        status: 400,
        message: 'Payment session does not match order',
      });
      expect(Order.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('does not decrement stock if atomic update loses a race', async () => {
      const order = buildOrderDoc();
      (Order.findById as jest.Mock).mockResolvedValueOnce(order);
      mockSessionRetrieve.mockResolvedValueOnce({
        payment_status: 'paid',
        amount_total: 22000000,
        metadata: { orderId: ORDER_ID },
      });
      (Order.findOneAndUpdate as jest.Mock).mockResolvedValueOnce(null);

      const result = await verifyStripePayment(USER_ID, ORDER_ID, 'sess_ok');

      expect(result).toBe(order);
      expect(Cart.findOneAndUpdate).not.toHaveBeenCalled();
      expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('marks order paid atomically, clears cart, and decrements stock once', async () => {
      const order = buildOrderDoc();
      const updated = buildOrderDoc({ payment: true, status: 'Placed' });
      (Order.findById as jest.Mock).mockResolvedValueOnce(order);
      mockSessionRetrieve.mockResolvedValueOnce({
        payment_status: 'paid',
        amount_total: 22000000,
        metadata: { orderId: ORDER_ID },
      });
      (Order.findOneAndUpdate as jest.Mock).mockResolvedValueOnce(updated);

      const result = await verifyStripePayment(USER_ID, ORDER_ID, 'sess_ok');

      expect(Order.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: ORDER_ID, payment: false },
        { status: 'Placed', payment: true },
        { new: true }
      );
      expect(Cart.findOneAndUpdate).toHaveBeenCalledTimes(1);
      expect(Product.findByIdAndUpdate).toHaveBeenCalledTimes(1);
      expect(result).toBe(updated);
    });
  });

  describe('handleStripeWebhookEvent', () => {
    it('does not decrement stock twice when atomic update returns null', async () => {
      const order = buildOrderDoc();
      (Order.findById as jest.Mock).mockResolvedValueOnce(order);
      (Order.findOneAndUpdate as jest.Mock).mockResolvedValueOnce(null);

      const result = await handleStripeWebhookEvent({
        type: 'checkout.session.completed',
        data: { object: { metadata: { orderId: ORDER_ID } } },
      } as any);

      expect(result).toMatchObject({ success: true, message: 'Payment already verified via webhook' });
      expect(Cart.findOneAndUpdate).not.toHaveBeenCalled();
      expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    });
  });
});
