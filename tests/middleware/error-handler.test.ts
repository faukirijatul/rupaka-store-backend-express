import { errorHandler } from '../../src/middleware/error-handler.js';
import { AppError } from '../../src/utils/app-error.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

describe('middleware/errorHandler', () => {
  it('handles AppError with statusCode, message, and optional details', () => {
    const req = createMockRequest();
    const res = createMockResponse();
    const err = new AppError(400, 'Some products are not available', { unavailableProducts: ['p1'] });

    errorHandler(err, req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(getLastJsonBody(res)).toEqual({
      success: false,
      message: 'Some products are not available',
      unavailableProducts: ['p1'],
    });
  });

  it('handles legacy { status, message } error objects cleanly without leaking extra keys', () => {
    const req = createMockRequest();
    const res = createMockResponse();

    errorHandler({ status: 404, message: 'Order not found', secret: 'hidden' }, req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(404);
    expect(getLastJsonBody(res)).toEqual({
      success: false,
      message: 'Order not found',
    });
  });

  it('handles CORS errors with 403', () => {
    const req = createMockRequest();
    const res = createMockResponse();

    errorHandler(new Error('Not allowed by CORS'), req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect(getLastJsonBody(res)).toEqual({
      success: false,
      message: 'Not allowed by CORS',
    });
  });

  it('handles unexpected errors with 500', () => {
    const req = createMockRequest();
    const res = createMockResponse();
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    errorHandler(new Error('boom'), req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(getLastJsonBody(res)).toMatchObject({
      success: false,
      message: 'Internal server error',
    });
    spy.mockRestore();
  });
});
