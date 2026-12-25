import crypto from 'node:crypto';

import {
  createSnapTransaction,
  getMidtransTransactionStatus,
  mapMidtransStatus,
  verifyMidtransSignature,
} from '../../src/services/midtrans.service.js';

const mockFetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-test123';
  process.env.MIDTRANS_IS_PRODUCTION = 'false';
  (global as unknown as { fetch: jest.Mock }).fetch = mockFetch;
});

describe('services/midtrans.service', () => {
  it('maps Midtrans transaction statuses accurately', () => {
    expect(mapMidtransStatus('settlement')).toBe('paid');
    expect(mapMidtransStatus('capture', 'accept')).toBe('paid');
    expect(mapMidtransStatus('capture', 'challenge')).toBe('pending');
    expect(mapMidtransStatus('pending')).toBe('pending');
    expect(mapMidtransStatus('expire')).toBe('failed');
    expect(mapMidtransStatus('cancel')).toBe('failed');
    expect(mapMidtransStatus('deny')).toBe('failed');
  });

  it('creates a Snap redirect transaction using Basic Auth', async () => {
    const fakeRedirect = 'snap-redirect-url';
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        token: 'snap-token-1',
        redirect_url: fakeRedirect,
      }),
    });

    const result = await createSnapTransaction({
      orderId: 'order-123',
      grossAmount: 132000,
      items: [
        {
          id: 'p1',
          price: 120000,
          quantity: 1,
          name: 'Kemeja Polos Hitam Super Panjang Namanya Lebih Dari Lima Puluh Karakter',
        },
        { id: 'SHIPPING', price: 12000, quantity: 1, name: 'Shipping (JNE REG)' },
      ],
      customer: {
        firstName: 'Budi',
        email: 'budi@example.com',
        phone: '+6281234567890',
      },
      finishUrl: '/success?orderId=order-123',
    });

    expect(result.token).toBe('snap-token-1');
    expect(result.redirect_url).toBe(fakeRedirect);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [, init] = mockFetch.mock.calls[0];
    const parsedBody = JSON.parse(init.body);
    expect(parsedBody.item_details[0].name.length).toBeLessThanOrEqual(50);
    expect(parsedBody.callbacks.finish).toBe('/success?orderId=order-123');
  });

  it('verifies SHA-512 webhook signatures securely', () => {
    const order_id = 'order-123';
    const status_code = '200';
    const gross_amount = '132000.00';
    const validSig = crypto
      .createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}SB-Mid-server-test123`)
      .digest('hex');

    expect(verifyMidtransSignature({ order_id, status_code, gross_amount, signature_key: validSig })).toBe(true);
    expect(verifyMidtransSignature({ order_id, status_code, gross_amount, signature_key: 'bad-signature' })).toBe(false);
    expect(verifyMidtransSignature({ order_id, status_code })).toBe(false);
  });

  it('fetches Midtrans transaction status', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        order_id: 'order-123',
        transaction_status: 'settlement',
        payment_type: 'qris',
      }),
    });

    const status = await getMidtransTransactionStatus('order-123');
    expect(status.transaction_status).toBe('settlement');
    expect(status.payment_type).toBe('qris');
  });
});
