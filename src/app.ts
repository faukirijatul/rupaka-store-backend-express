import express from 'express';
import 'dotenv/config';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';

import { connectDb } from './config/mongodb.js';
import { swaggerSpec } from './config/swagger.js';
import userRouter from './routes/user.route.js';
import productRouter from './routes/product.route.js';
import cartRouter from './routes/cart.route.js';
import orderRouter from './routes/order.route.js';
import shippingRouter from './routes/shipping.route.js';
import healthRouter from './routes/health.route.js';
import { errorHandler } from './middleware/error-handler.js';

const app = express();

const apiVersion = '/api/v1';

app.disable('x-powered-by');

connectDb();

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

const allowedOrigins = (() => {
  const prodOrigin = 'https://rupaka.fauki.com';
  const clientUrls =
    process.env.CLIENT_URL !== undefined
      ? process.env.CLIENT_URL.split(',')
          .map((o) => o.trim())
          .filter(Boolean)
      : [];
  if (process.env.NODE_ENV === 'production') {
    return clientUrls.length > 0 ? clientUrls : [prodOrigin];
  }
  return clientUrls;
})();

const isLocalhostOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  } catch {
    return false;
  }
};

app.use(
  cors({
    origin: (origin, callback) => {
      // No Origin header (e.g. curl, server-to-server requests): allow but
      // do not set Access-Control-Allow-Origin to * implicitly.
      if (!origin) {
        callback(null, true);
        return;
      }

      if (process.env.NODE_ENV === 'production') {
        // Production: only allow the configured production origin.
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
        return;
      }

      // Non-production: allow localhost and origins in allowedOrigins (from CLIENT_URL).
      if (isLocalhostOrigin(origin) || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
    maxAge: 86400,
  })
);

// Catalogue reads are public and identical for every visitor, so browsers and
// the CDN can reuse them briefly without ever serving stale data for long.
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.startsWith(`${apiVersion}/products`)) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  }
  next();
});

app.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'Rupaka API',
    version: '1.0.0',
    endpoints: [
      `${apiVersion}/products`,
      `${apiVersion}/auth`,
      `${apiVersion}/users/me`,
      `${apiVersion}/cart`,
      `${apiVersion}/orders`,
      `${apiVersion}/shipping`,
      `${apiVersion}/webhooks/midtrans`,
    ],
  });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(apiVersion, userRouter);
app.use(`${apiVersion}/products`, productRouter);
app.use(`${apiVersion}/cart`, cartRouter);
app.use(apiVersion, orderRouter);
app.use(`${apiVersion}/shipping`, shippingRouter);
app.use(`${apiVersion}/health`, healthRouter);

app.use(errorHandler);

export default app;
