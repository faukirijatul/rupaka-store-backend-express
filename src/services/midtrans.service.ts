import crypto from 'node:crypto';

import { AppError } from '../utils/app-error.js';

const getMidtransConfig = () => {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';

  if (!serverKey) {
    throw new AppError(500, 'MIDTRANS_SERVER_KEY is not configured');
  }

  const snapBaseUrl = isProduction ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
  const apiBaseUrl = isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

  return { serverKey, isProduction, snapBaseUrl, apiBaseUrl, authHeader };
};

export interface MidtransItemDetail {
  id: string;
  price: number;
  quantity: number;
  name: string;
}

export interface CreateSnapTransactionInput {
  orderId: string;
  grossAmount: number;
  items: MidtransItemDetail[];
  customer: {
    firstName: string;
    email: string;
    phone: string;
  };
  finishUrl: string;
}

export interface SnapTransactionResponse {
  token: string;
  redirect_url: string;
}

export interface MidtransStatusResponse {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  gross_amount?: string;
  payment_type?: string;
  transaction_status?: string;
  fraud_status?: string;
  signature_key?: string;
}

export type MappedPaymentState = 'paid' | 'pending' | 'failed';

export const mapMidtransStatus = (transactionStatus?: string, fraudStatus?: string): MappedPaymentState => {
  const status = (transactionStatus || '').toLowerCase();
  const fraud = (fraudStatus || '').toLowerCase();

  if (status === 'settlement') return 'paid';
  if (status === 'capture') {
    return fraud === 'challenge' ? 'pending' : 'paid';
  }
  if (status === 'pending' || status === '') return 'pending';
  if (['deny', 'cancel', 'expire', 'failure'].includes(status)) return 'failed';
  return 'pending';
};

export const createSnapTransaction = async (input: CreateSnapTransactionInput): Promise<SnapTransactionResponse> => {
  const { snapBaseUrl, authHeader } = getMidtransConfig();

  const body = {
    transaction_details: {
      order_id: input.orderId,
      gross_amount: Math.round(input.grossAmount),
    },
    item_details: input.items.map((item) => ({
      id: item.id,
      price: Math.round(item.price),
      quantity: Math.round(item.quantity),
      name: item.name.slice(0, 50),
    })),
    customer_details: {
      first_name: input.customer.firstName.slice(0, 50),
      email: input.customer.email,
      phone: input.customer.phone,
    },
    callbacks: {
      finish: input.finishUrl,
    },
  };

  const response = await fetch(`${snapBaseUrl}/snap/v1/transactions`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as
    | (Partial<SnapTransactionResponse> & { error_messages?: string[] })
    | null;

  if (!response.ok || !payload?.redirect_url || !payload?.token) {
    const message = payload?.error_messages?.join(', ') || 'Failed to create Midtrans Snap transaction';
    throw new AppError(response.status >= 400 && response.status < 500 ? response.status : 502, message);
  }

  return {
    token: payload.token,
    redirect_url: payload.redirect_url,
  };
};

export const verifyMidtransSignature = (payload: {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}): boolean => {
  const { serverKey } = getMidtransConfig();
  const { order_id, status_code, gross_amount, signature_key } = payload;

  if (!order_id || !status_code || !gross_amount || !signature_key) {
    return false;
  }

  const expected = crypto
    .createHash('sha512')
    .update(`${order_id}${status_code}${gross_amount}${serverKey}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signature_key, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

export const getMidtransTransactionStatus = async (orderId: string): Promise<MidtransStatusResponse> => {
  const { apiBaseUrl, authHeader } = getMidtransConfig();

  const response = await fetch(`${apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: authHeader,
    },
  });

  const payload = (await response.json().catch(() => null)) as MidtransStatusResponse | null;
  if (!response.ok || !payload) {
    throw new AppError(
      response.status >= 400 && response.status < 500 ? response.status : 502,
      payload?.status_message || 'Failed to fetch Midtrans transaction status'
    );
  }

  return payload;
};
