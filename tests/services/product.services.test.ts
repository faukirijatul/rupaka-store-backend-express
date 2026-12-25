const mockSelect = jest.fn();
const mockLimit = jest.fn(() => ({ select: mockSelect }));
const mockSkip = jest.fn(() => ({ limit: mockLimit }));
const mockSort = jest.fn(() => ({ skip: mockSkip }));

jest.mock('../../src/models/product.model.js', () => ({
  __esModule: true,
  default: {
    find: jest.fn(() => ({ sort: mockSort })),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../../src/config/cloudinary.js', () => ({
  __esModule: true,
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
}));

import Product from '../../src/models/product.model.js';
import { getAllProductsService } from '../../src/services/product.services.js';

beforeEach(() => {
  jest.clearAllMocks();
  mockSelect.mockResolvedValue([]);
  (Product.countDocuments as jest.Mock).mockResolvedValue(25);
});

describe('services/product.services (getAllProductsService pagination)', () => {
  it('defaults to page=1 and limit=10 when query params are omitted', async () => {
    const result = await getAllProductsService({});

    expect(mockSkip).toHaveBeenCalledWith(0);
    expect(mockLimit).toHaveBeenCalledWith(10);
    expect(result.pagination).toEqual({
      currentPage: 1,
      totalPages: 3,
      totalProducts: 25,
      limit: 10,
    });
  });

  it('falls back to page=1 and limit=10 when query params are non-numeric', async () => {
    const result = await getAllProductsService({ page: 'abc', limit: 'xyz' });

    expect(mockSkip).toHaveBeenCalledWith(0);
    expect(mockLimit).toHaveBeenCalledWith(10);
    expect(result.pagination.currentPage).toBe(1);
    expect(result.pagination.limit).toBe(10);
  });

  it('clamps negative page to 1 and oversized limit to 100', async () => {
    const result = await getAllProductsService({ page: '-5', limit: '500' });

    expect(mockSkip).toHaveBeenCalledWith(0);
    expect(mockLimit).toHaveBeenCalledWith(100);
    expect(result.pagination).toEqual({
      currentPage: 1,
      totalPages: 1,
      totalProducts: 25,
      limit: 100,
    });
  });
});
