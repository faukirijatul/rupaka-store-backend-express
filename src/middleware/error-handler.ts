import type { ErrorRequestHandler } from 'express';

import { AppError } from '../utils/app-error.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: Record<string, unknown> = {
      success: false,
      message: err.message,
    };
    if (err.details) {
      Object.assign(body, err.details);
    }
    res.status(err.statusCode).json(body);
    return;
  }

  if (err && typeof err === 'object' && typeof (err as Record<string, unknown>).status === 'number') {
    const legacyErr = err as Record<string, unknown>;
    const body: Record<string, unknown> = {
      success: false,
      message: typeof legacyErr.message === 'string' ? legacyErr.message : 'Request failed',
    };
    if (legacyErr.unavailableProducts !== undefined) {
      body.unavailableProducts = legacyErr.unavailableProducts;
    }
    res.status(legacyErr.status as number).json(body);
    return;
  }

  if (err instanceof Error && err.message.includes('CORS')) {
    res.status(403).json({ success: false, message: err.message });
    return;
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' && err instanceof Error ? { error: err.message } : {}),
  });
};
