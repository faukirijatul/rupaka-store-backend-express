import {
  calculateShippingRates,
  clearShippingCache,
  resolveSelectedShippingRate,
  searchDestinations,
} from '../../src/services/shipping.service.js';

const mockFetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  clearShippingCache();
  process.env.RAJAONGKIR_API_KEY = 'test-rajaongkir-key';
  process.env.RAJAONGKIR_ORIGIN_ID = '8509';
  process.env.RAJAONGKIR_BASE_URL = 'https://rajaongkir.komerce.id/api/v1';
  process.env.RAJAONGKIR_COURIERS = 'jne:jnt:sicepat';
  (global as unknown as { fetch: jest.Mock }).fetch = mockFetch;
});

describe('services/shipping.service', () => {
  it('throws 400 when search query is shorter than 2 characters', async () => {
    await expect(searchDestinations('a')).rejects.toMatchObject({ statusCode: 400 });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('searches domestic destinations and caches the result', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        meta: { status: 'success', code: 200, message: 'OK' },
        data: [
          {
            id: 8509,
            label: 'KLAPANUNGGAL, KLAPANUNGGAL, BOGOR, JAWA BARAT, 16710',
            province_name: 'JAWA BARAT',
            city_name: 'BOGOR',
            district_name: 'KLAPANUNGGAL',
            subdistrict_name: 'KLAPANUNGGAL',
            zip_code: '16710',
          },
        ],
      }),
    });

    const first = await searchDestinations('klapanunggal');
    const second = await searchDestinations('klapanunggal');

    expect(first).toHaveLength(1);
    expect(first[0].id).toBe(8509);
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('calculates shipping rates using RajaOngkir V2 and caches them', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        meta: { status: 'success', code: 200, message: 'OK' },
        data: [
          {
            name: 'Jalur Nugraha Ekakurir (JNE)',
            code: 'jne',
            service: 'REG',
            description: 'Layanan Reguler',
            cost: 12000,
            etd: '2-3 day',
          },
        ],
      }),
    });

    const result = await calculateShippingRates({ destinationId: '17500', weight: 500, courier: 'jne' });
    const cached = await calculateShippingRates({ destinationId: '17500', weight: 500, courier: 'jne' });

    expect(result.originId).toBe('8509');
    expect(result.rates[0].cost).toBe(12000);
    expect(cached).toEqual(result);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('resolves selected courier and service rate and rejects unknown services', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        meta: { status: 'success', code: 200, message: 'OK' },
        data: [
          {
            name: 'JNE',
            code: 'jne',
            service: 'REG',
            description: 'Layanan Reguler',
            cost: 12000,
            etd: '2-3 day',
          },
        ],
      }),
    });

    const resolved = await resolveSelectedShippingRate({
      destinationId: '17500',
      destinationLabel: 'BANDUNG',
      courier: 'jne',
      service: 'reg',
      weight: 500,
    });

    expect(resolved).toMatchObject({
      originId: '8509',
      destinationId: '17500',
      courier: 'jne',
      service: 'REG',
      cost: 12000,
      weight: 500,
    });

    await expect(
      resolveSelectedShippingRate({
        destinationId: '17500',
        courier: 'jne',
        service: 'YES',
        weight: 500,
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
