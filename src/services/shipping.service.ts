import Product from '../models/product.model.js';
import type { IOrderShipping, OrderItemInput } from '../types/index.js';
import { AppError } from '../utils/app-error.js';

const DEFAULT_BASE_URL = 'https://rajaongkir.komerce.id/api/v1';
const DEFAULT_COURIERS = 'jne:jnt:sicepat';
const DEFAULT_PRODUCT_WEIGHT = 250;
const DESTINATION_CACHE_TTL_MS = 10 * 60 * 1000;
const RATES_CACHE_TTL_MS = 5 * 60 * 1000;

export interface ShippingDestination {
  id: number;
  label: string;
  province_name: string;
  city_name: string;
  district_name: string;
  subdistrict_name: string;
  zip_code: string;
}

export interface ShippingRate {
  name: string;
  code: string;
  service: string;
  description: string;
  cost: number;
  etd: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const destinationCache = new Map<string, CacheEntry<ShippingDestination[]>>();
const ratesCache = new Map<string, CacheEntry<ShippingRate[]>>();

const getConfig = () => {
  const apiKey = process.env.RAJAONGKIR_API_KEY?.trim();
  const originId = process.env.RAJAONGKIR_ORIGIN_ID?.trim();
  const baseUrl = (process.env.RAJAONGKIR_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/$/, '');
  const couriers = process.env.RAJAONGKIR_COURIERS?.trim() || DEFAULT_COURIERS;

  if (!apiKey) {
    throw new AppError(500, 'RAJAONGKIR_API_KEY is not configured');
  }
  if (!originId) {
    throw new AppError(500, 'RAJAONGKIR_ORIGIN_ID is not configured');
  }

  return { apiKey, originId, baseUrl, couriers };
};

const readCache = <T>(cache: Map<string, CacheEntry<T>>, key: string): T | null => {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
};

const writeCache = <T>(cache: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number) => {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
};

export const clearShippingCache = () => {
  destinationCache.clear();
  ratesCache.clear();
};

const parseRajaOngkirResponse = async <T>(response: Response, fallbackMessage: string): Promise<T> => {
  const payload = (await response.json().catch(() => null)) as {
    meta?: { message?: string; code?: number; status?: string };
    data?: T;
  } | null;

  if (!response.ok || (payload?.meta?.status && payload.meta.status !== 'success')) {
    const status = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw new AppError(status, payload?.meta?.message || fallbackMessage);
  }

  if (!payload || payload.data === undefined) {
    throw new AppError(502, fallbackMessage);
  }

  return payload.data;
};

export const searchDestinations = async (
  search: string,
  limit = 10,
  offset = 0
): Promise<ShippingDestination[]> => {
  const trimmed = search.trim();
  if (trimmed.length < 2) {
    throw new AppError(400, 'Search query must be at least 2 characters');
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 10), 20);
  const safeOffset = Math.max(0, Number(offset) || 0);
  const cacheKey = `${trimmed.toLowerCase()}:${safeLimit}:${safeOffset}`;
  const cached = readCache(destinationCache, cacheKey);
  if (cached) return cached;

  const { apiKey, baseUrl } = getConfig();
  const params = new URLSearchParams({
    search: trimmed,
    limit: String(safeLimit),
    offset: String(safeOffset),
  });

  const response = await fetch(`${baseUrl}/destination/domestic-destination?${params.toString()}`, {
    method: 'GET',
    headers: { key: apiKey },
  });

  const data = await parseRajaOngkirResponse<ShippingDestination[]>(
    response,
    'Failed to fetch shipping destinations'
  );
  const normalized = Array.isArray(data) ? data : [];
  writeCache(destinationCache, cacheKey, normalized, DESTINATION_CACHE_TTL_MS);
  return normalized;
};

export const calculateProductsWeight = async (
  products: Array<Pick<OrderItemInput, 'product' | 'quantity'>>
): Promise<number> => {
  if (!products || products.length === 0) return DEFAULT_PRODUCT_WEIGHT;

  const ids = products.map((item) => item.product);
  const dbProducts = await Product.find({ _id: { $in: ids } }).select('weight');
  const weightMap = new Map<string, number>();

  for (const prod of dbProducts) {
    const rawWeight = typeof prod.weight === 'number' && prod.weight > 0 ? prod.weight : DEFAULT_PRODUCT_WEIGHT;
    weightMap.set(prod._id.toString(), rawWeight);
  }

  const total = products.reduce((sum, item) => {
    const unitWeight = weightMap.get(String(item.product)) ?? DEFAULT_PRODUCT_WEIGHT;
    return sum + unitWeight * item.quantity;
  }, 0);

  return Math.max(1, Math.round(total));
};

export const calculateShippingRates = async (input: {
  destinationId: string;
  weight: number;
  courier?: string;
}): Promise<{ originId: string; destinationId: string; weight: number; rates: ShippingRate[] }> => {
  const { apiKey, originId, baseUrl, couriers } = getConfig();
  const destinationId = input.destinationId.trim();
  if (!destinationId) {
    throw new AppError(400, 'Destination ID is required');
  }

  const safeWeight = Math.max(1, Math.round(input.weight));
  const selectedCouriers = input.courier?.trim().toLowerCase() || couriers;
  const cacheKey = `${originId}:${destinationId}:${safeWeight}:${selectedCouriers}`;
  const cached = readCache(ratesCache, cacheKey);
  if (cached) {
    return { originId, destinationId, weight: safeWeight, rates: cached };
  }

  const body = new URLSearchParams({
    origin: originId,
    destination: destinationId,
    weight: String(safeWeight),
    courier: selectedCouriers,
    price: 'lowest',
  });

  const response = await fetch(`${baseUrl}/calculate/domestic-cost`, {
    method: 'POST',
    headers: {
      key: apiKey,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const data = await parseRajaOngkirResponse<ShippingRate[]>(response, 'Failed to calculate shipping rates');
  const normalized = Array.isArray(data) ? data : [];
  writeCache(ratesCache, cacheKey, normalized, RATES_CACHE_TTL_MS);

  return { originId, destinationId, weight: safeWeight, rates: normalized };
};

export const resolveSelectedShippingRate = async (input: {
  destinationId: string;
  destinationLabel?: string;
  courier: string;
  service: string;
  weight: number;
}): Promise<IOrderShipping> => {
  const courierCode = input.courier.trim().toLowerCase();
  const serviceCode = input.service.trim().toUpperCase();

  const result = await calculateShippingRates({
    destinationId: input.destinationId,
    weight: input.weight,
    courier: courierCode,
  });

  const match = result.rates.find(
    (rate) => rate.code.toLowerCase() === courierCode && rate.service.toUpperCase() === serviceCode
  );

  if (!match) {
    throw new AppError(400, 'Selected shipping courier or service is not available');
  }

  return {
    originId: result.originId,
    destinationId: result.destinationId,
    destinationLabel: input.destinationLabel,
    courier: match.code.toLowerCase(),
    service: match.service,
    description: match.description,
    etd: match.etd,
    weight: result.weight,
    cost: match.cost,
  };
};

export const trackWaybill = async (courier: string, trackingNumber: string) => {
  const { apiKey, baseUrl } = getConfig();
  const cleanCourier = courier.trim().toLowerCase();
  const cleanAwb = trackingNumber.trim();

  if (!cleanCourier || !cleanAwb) {
    throw new AppError(400, 'Courier and tracking number are required');
  }

  const params = new URLSearchParams({
    awb: cleanAwb,
    courier: cleanCourier,
  });

  const response = await fetch(`${baseUrl}/track/waybill?${params.toString()}`, {
    method: 'POST',
    headers: { key: apiKey },
  });

  return parseRajaOngkirResponse<unknown>(response, 'Failed to track shipment');
};
