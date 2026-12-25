import * as productController from '../../src/controllers/product.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/product.services.js', () => ({
  __esModule: true,
  addProductService: jest.fn().mockImplementation(async (body: any, files: any[]) => {
    if (!files || files.length === 0) throw { status: 400, message: 'Image is required' };
    return { _id: 'prod-1', name: body.name };
  }),
  getAllProductsService: jest.fn().mockResolvedValue({
    success: true,
    products: [],
    pagination: { currentPage: 1, totalPages: 0, totalProducts: 0, limit: 10 },
  }),
  getProductByIdService: jest.fn(),
  updateProductService: jest.fn(),
  deleteProductService: jest.fn(),
}));

import * as productSvc from '../../src/services/product.services.js';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/product.controller', () => {
  describe('addProduct', () => {
    it('forwards 400 error to next when no image is provided', async () => {
      const req = createMockRequest({
        body: { name: 'Kaos', price: '100', category: 'Men', subCategory: 'Top', sizes: '[]' },
        files: [],
      });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.addProduct(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Image is required' });
    });

    it('creates a product and returns it', async () => {
      const req = createMockRequest({
        body: {
          name: 'Kaos Polos',
          description: 'Test',
          price: '100000',
          category: 'Men',
          subCategory: 'Topwear',
          sizes: JSON.stringify([{ size: 'M', quantity: 10 }]),
        },
        files: [{ originalname: 'test.jpg' }],
      });
      const res = createMockResponse();

      await productController.addProduct(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(201);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, message: 'Product added' });
    });

    it('forwards error to next when save fails', async () => {
      const err = new Error('db down');
      (productSvc.addProductService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({
        body: { name: 'Kaos', price: '100', category: 'Men', subCategory: 'Top', sizes: '[]' },
        files: [{ originalname: 'test.jpg' }],
      });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.addProduct(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });
  });

  describe('getAllProducts', () => {
    it('returns products with pagination', async () => {
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();

      await productController.getAllProducts(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('forwards error to next on failure', async () => {
      const err = new Error('db down');
      (productSvc.getAllProductsService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.getAllProducts(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });
  });

  describe('getProductById', () => {
    it('forwards 404 error to next when not found', async () => {
      const err = { status: 404, message: 'Product not found' };
      (productSvc.getProductByIdService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.getProductById(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('returns the product', async () => {
      (productSvc.getProductByIdService as jest.Mock).mockResolvedValueOnce({ _id: 'p1', name: 'Kaos' });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();

      await productController.getProductById(req, res, jest.fn());
      await flushAsync();

      expect(getLastJsonBody(res)).toMatchObject({ success: true });
    });
  });

  describe('updateProduct', () => {
    it('forwards 404 error to next when not found', async () => {
      const err = { status: 404, message: 'Product not found' };
      (productSvc.updateProductService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ params: { id: 'p1' }, body: {} });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.updateProduct(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('updates successfully', async () => {
      (productSvc.updateProductService as jest.Mock).mockResolvedValueOnce({ name: 'Updated' });
      const req = createMockRequest({ params: { id: 'p1' }, body: { name: 'Updated' } });
      const res = createMockResponse();

      await productController.updateProduct(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('deleteProduct', () => {
    it('forwards 404 error to next when not found', async () => {
      const err = { status: 404, message: 'Product not found' };
      (productSvc.deleteProductService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      const next = jest.fn();

      await productController.deleteProduct(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('deletes successfully', async () => {
      (productSvc.deleteProductService as jest.Mock).mockResolvedValueOnce({ _id: 'p1' });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();

      await productController.deleteProduct(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
