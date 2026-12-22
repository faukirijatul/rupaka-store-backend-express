import * as productController from '../../src/controllers/product.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/product.services.js', () => ({
  __esModule: true,
  addProductService: jest.fn().mockImplementation(async (body: any, files: any[]) => {
    if (!files || files.length === 0) throw { status: 400, message: 'Image is required' };
    return { _id: 'prod-1', name: body.name };
  }),
  getAllProductsService: jest
    .fn()
    .mockResolvedValue({
      success: true,
      products: [],
      pagination: { currentPage: 1, totalPages: 0, totalProducts: 0, limit: 40 },
    }),
  getProductByIdService: jest.fn(),
  updateProductService: jest.fn(),
  deleteProductService: jest.fn(),
}));

// eslint-disable-next-line import/first
import * as productSvc from '../../src/services/product.services.js';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/product.controller', () => {
  describe('addProduct', () => {
    it('responds 400 when no image is provided', async () => {
      const req = createMockRequest({
        body: { name: 'Kaos', price: '100', category: 'Men', subCategory: 'Top', sizes: '[]' },
        files: [],
      });
      const res = createMockResponse();
      await productController.addProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(400);
      expect(getLastJsonBody(res)).toMatchObject({ success: false, message: 'Image is required' });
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
      expect(res.status).toHaveBeenCalledWith(201);
      expect(getLastJsonBody(res)).toMatchObject({ success: true, message: 'Product added' });
    });

    it('responds 500 when save fails', async () => {
      (productSvc.addProductService as jest.Mock).mockRejectedValueOnce(new Error('db down'));
      const req = createMockRequest({
        body: { name: 'Kaos', price: '100', category: 'Men', subCategory: 'Top', sizes: '[]' },
        files: [{ originalname: 'test.jpg' }],
      });
      const res = createMockResponse();
      await productController.addProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(500);
    });
  });

  describe('getAllProducts', () => {
    it('returns products with pagination', async () => {
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();
      await productController.getAllProducts(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(200);
    });
    it('responds 500 on error', async () => {
      (productSvc.getAllProductsService as jest.Mock).mockRejectedValueOnce(new Error('db down'));
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();
      await productController.getAllProducts(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(500);
    });
  });

  describe('getProductById', () => {
    it('responds 404 when not found', async () => {
      (productSvc.getProductByIdService as jest.Mock).mockRejectedValueOnce({
        status: 404,
        message: 'Product not found',
      });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      await productController.getProductById(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(404);
    });
    it('returns the product', async () => {
      (productSvc.getProductByIdService as jest.Mock).mockResolvedValueOnce({ _id: 'p1', name: 'Kaos' });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      await productController.getProductById(req, res, jest.fn());
      expect(getLastJsonBody(res)).toMatchObject({ success: true });
    });
  });

  describe('updateProduct', () => {
    it('responds 404 when not found', async () => {
      (productSvc.updateProductService as jest.Mock).mockRejectedValueOnce({
        status: 404,
        message: 'Product not found',
      });
      const req = createMockRequest({ params: { id: 'p1' }, body: {} });
      const res = createMockResponse();
      await productController.updateProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(404);
    });
    it('updates successfully', async () => {
      (productSvc.updateProductService as jest.Mock).mockResolvedValueOnce({ name: 'Updated' });
      const req = createMockRequest({ params: { id: 'p1' }, body: { name: 'Updated' } });
      const res = createMockResponse();
      await productController.updateProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('deleteProduct', () => {
    it('responds 404 when not found', async () => {
      (productSvc.deleteProductService as jest.Mock).mockRejectedValueOnce({
        status: 404,
        message: 'Product not found',
      });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      await productController.deleteProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(404);
    });
    it('deletes successfully', async () => {
      (productSvc.deleteProductService as jest.Mock).mockResolvedValueOnce({ _id: 'p1' });
      const req = createMockRequest({ params: { id: 'p1' } });
      const res = createMockResponse();
      await productController.deleteProduct(req, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
