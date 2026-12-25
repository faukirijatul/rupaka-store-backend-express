import * as orderController from '../../src/controllers/order.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/order.service.js', () => ({
  __esModule: true,
  handleMidtransWebhookService: jest.fn(),
}));

import * as orderSvc from '../../src/services/order.service.js';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/order.controller midtransWebhook', () => {
  it('forwards webhook error to next when signature verification fails', async () => {
    const err = { status: 403, message: 'Invalid Midtrans signature' };
    (orderSvc.handleMidtransWebhookService as jest.Mock).mockRejectedValueOnce(err);

    const req = createMockRequest({
      body: { order_id: '64b7f1a2c3d4e5f607182932', signature_key: 'bad-sig' },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await orderController.midtransWebhook(req, res, next);
    await flushAsync();

    expect(next).toHaveBeenCalledWith(err);
  });

  it('processes valid Midtrans webhook payload and returns 200', async () => {
    (orderSvc.handleMidtransWebhookService as jest.Mock).mockResolvedValueOnce({
      success: true,
      message: 'Payment verified via Midtrans webhook',
    });

    const payload = {
      order_id: '64b7f1a2c3d4e5f607182932',
      status_code: '200',
      gross_amount: '132000.00',
      transaction_status: 'settlement',
      signature_key: 'valid-sig',
    };
    const req = createMockRequest({ body: payload });
    const res = createMockResponse();

    await orderController.midtransWebhook(req, res, jest.fn());
    await flushAsync();

    expect(orderSvc.handleMidtransWebhookService).toHaveBeenCalledWith(payload);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(getLastJsonBody(res)).toEqual({
      success: true,
      message: 'Payment verified via Midtrans webhook',
    });
  });
});
