# Rupaka API — Express · TypeScript · MongoDB

REST API for **Rupaka**, a full-stack clothing e-commerce application. The service owns
authentication, catalog management, shopping cart persistence, RajaOngkir V2 shipping & tracking,
checkout (Cash on Delivery and Midtrans Snap redirect), order lifecycle management, and
Cloudinary-backed product image storage.

|                   |                                       |
| ----------------- | ------------------------------------- |
| **Runtime**       | Node.js 18+ (ESM, `"type": "module"`) |
| **Language**      | TypeScript 5.6 (strict mode)          |
| **Framework**     | Express 4                             |
| **Database**      | MongoDB via Mongoose 8                |
| **Tests**         | Jest 29 + ts-jest + Supertest         |
| **Default port**  | `8500`                                |
| **API base path** | `/api/v1`                             |

Related: [Frontend repository](https://github.com/faukirijatul/ecommerce-frontend-react) ·
[Live demo](https://rupaka.fauki.com)

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Architecture at a glance](#architecture-at-a-glance)
4. [Project structure](#project-structure)
5. [Getting started](#getting-started)
6. [Environment variables](#environment-variables)
7. [Available scripts](#available-scripts)
8. [API overview](#api-overview)
9. [Authentication model](#authentication-model)
10. [Data models](#data-models)
11. [Error handling conventions](#error-handling-conventions)
12. [Testing](#testing)
13. [Deployment](#deployment)
14. [Known limitations](#known-limitations)
15. [Documentation index](#documentation-index)

---

## Features

- **Authentication & authorization** — email/password registration and login, bcrypt password
  hashing, short-lived access token plus long-lived refresh token stored in cookies, transparent
  access-token renewal inside the auth middleware, and role-based guards (`user`, `admin`).
- **Email service** — transactional email via Resend (password reset, welcome email); missing
  `RESEND_API_KEY` logs a message and skips delivery.

- **Product catalog** — create, read, update and delete products; up to five images per product
  uploaded to Cloudinary with automatic rollback when a write fails; per-size inventory.
- **Search, filtering, sorting and pagination** — case-insensitive text search across name and
  description, multi-value `category`/`subCategory` filters, whitelisted sort fields, and
  page/limit pagination.
- **Shopping cart** — single-item add, bulk add (used to merge a guest's local cart after login),
  quantity updates, item removal, and "cart not found" tolerant reads.
- **Shipping & tracking** — RajaOngkir V2 destination search, domestic shipping rate calculation
  with in-memory TTL caching, server-side weight/cost validation, and waybill tracking.
- **Checkout** — Cash on Delivery and Midtrans Snap redirect flows that validate stock and shipping
  before accepting an order, handle SHA-512 verified webhooks, clear the cart, and record delivery data.
- **Order management** — customer order history, admin-wide order listing with filters and
  pagination, single-order lookup, and status transitions across a fixed status set.
- **Operational concerns** — CORS allow-list driven by environment configuration, request logging
  with Morgan, cookie parsing, JSON/urlencoded body parsing, 5 MB memory-buffered uploads, and
  rate limiting via `express-rate-limit` (`authLimiter`: 5 requests/minute for register/login,
  `apiWriteLimiter`: 30 writes/minute for cart/product/order write routes).
- **Zod validation** — all write endpoints use `validate` middleware (`src/middleware/validate.ts`);
  request bodies are parsed and validated with Zod schemas (`src/schemas/`); 400 responses with
  human-readable error messages when validation fails.
- **Test suite** — 12 Jest suites / 88 tests covering controllers, middleware, services,
  JWT utilities and email templates, with V8 coverage reporting.

## Tech stack

### Runtime dependencies

| Package         | Version      | Purpose                                                  |
| --------------- | ------------ | -------------------------------------------------------- |
| `express`       | ^4.21.2      | HTTP routing and middleware pipeline                     |
| `mongoose`      | ^8.13.0      | MongoDB ODM: schemas, models, population, atomic updates |
| `bcrypt`        | ^5.1.1       | Password hashing (cost factor 10)                        |
| `jsonwebtoken`  | ^9.0.2       | Access/refresh token signing and verification            |
| `cookie-parser` | ^1.4.7       | Reads `token` / `refreshToken` cookies                   |
| `cors`          | ^2.8.5       | Allow-list based cross-origin access with credentials    |
| `dotenv`        | ^16.4.7      | Environment variable loading                             |
| `multer`        | ^1.4.5-lts.2 | In-memory multipart uploads (images only, 5 MB cap)      |
| `cloudinary`    | ^2.6.0       | Image hosting, transformation and deletion               |
| `validator`     | ^13.15.0     | Email and password length validation                     |
| `zod`           | ^4.6.7       | Request schema validation via `validate` middleware      |
| `express-rate-limit` | ^8.7.6  | `authLimiter` (5/min auth) and `apiWriteLimiter` (30/min writes) |
| `swagger-ui-express` | ^5.0.1  | Interactive API docs served at `/api-docs`                |
| `morgan`        | ^1.10.0      | HTTP request logging (`dev` format)                      |

### Development dependencies

| Package            | Version           | Purpose                                               |
| ------------------ | ----------------- | ----------------------------------------------------- |
| `typescript`       | ^5.6.3            | Type checking and compilation to `dist/`              |
| `tsx`              | ^4.19.2           | Watch-mode TypeScript execution for `pnpm dev`        |
| `jest` / `ts-jest` | ^29.7.0 / ^29.2.5 | Test runner and TypeScript transform                  |
| `supertest`        | ^7.0.0            | HTTP assertions (available for route-level tests)     |
| `cross-env`        | ^7.0.3            | Cross-platform `NODE_ENV=test` for the test scripts   |
| `@types/*`         | —                 | Type definitions for Express, Jest, Multer, JWT, etc. |

---

## Architecture at a glance

```text
                    HTTP request (JSON / multipart / cookies)
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────┐
│ src/app.ts                                                         │
│  x-powered-by disabled                                             │
│  express.json({ limit: "1mb" }) → urlencoded() → cookieParser()    │
│  morgan("dev" | "combined", skipped in tests)                       │
│  cors({ origin: CLIENT_URL allow-list, credentials, maxAge: 1d })   │
│  Cache-Control for GET /api/v1/products*                            │
└───────────────────────────────┬────────────────────────────────────┘
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ src/routes/*.route.ts        /api/v1/{users|products|cart|order}   │
│  route-level guards: checkAuth, checkRole("admin"), upload.array() │
└───────────────────────────────┬────────────────────────────────────┘
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ src/controllers/*.controller.ts                                    │
│  validation → model queries → external services → res.status.json  │
└──────┬──────────────────┬──────────────────────┬───────────────────┘
       ▼                  ▼                      ▼
┌──────────────┐  ┌────────────────┐  ┌──────────────────────────────┐
│ src/models/  │  │ src/config/    │  │ src/utils/jwt.ts             │
│ Mongoose     │  │ mongodb        │  │ cookie issuance / revocation │
│ schemas      │  │ cloudinary     │  └──────────────────────────────┘
└──────┬───────┘  └────────────────┘
       ▼
   MongoDB Atlas / local mongod        Cloudinary CDN        Stripe API
```

Key architectural decisions:

- **Layered by responsibility** — routes declare the URL + guard contract, controllers delegate to
  a thin service layer (`src/services/*.service.ts`), services own the business logic, models
  describe persistence. Controllers stay free of Mongoose queries.
- **Cookies over `localStorage`** — the browser never handles raw JWTs; the API issues `token`
  (5 minutes) and `refreshToken` (30 days) cookies and the frontend uses `withCredentials`.
- **ESM with `.js` import specifiers** — source is written for `NodeNext` resolution, so relative
  imports end in `.js` even though the files are `.ts`. Jest strips those extensions via
  `moduleNameMapper`.
- **Stateless deploys** — the app connects to MongoDB on import and exports the Express instance,
  which makes it usable both by `src/index.ts` (`app.listen`) and by serverless hosts (Vercel).

## Project structure

```text
ecommerce-backend-express/
├── src/
│   ├── app.ts                     # Express app assembly, CORS, middleware, route mounting
│   ├── index.ts                   # Server entry point (app.listen on PORT)
│   ├── config/
│   │   ├── mongodb.ts             # connectDb(): mongoose.connect(DATABASE_URI)
│   │   ├── cloudinary.ts          # uploadImage(file, folder), deleteImage(public_id)
│   │   └── swagger.ts             # OpenAPI 3.0 spec served by swagger-ui-express at /api-docs
│   ├── controllers/
│   │   ├── user.controller.ts     # register, login, getUserProfile, updateUser, logout,
│   │                          # forgotPassword, resetPassword
│   │   ├── product.controller.ts  # addProduct, getAllProducts, getProductById,
│   │   │                          # updateProduct, deleteProduct
│   │   ├── cart.controller.ts     # addToCart, bulkAddToCart, getCart,
│   │   │                          # updateCartItem, removeFromCart
│   │   └── order.controller.ts    # createOrder (COD), createStripeOrder, stripeVerify,
│   │                              # getUserOrders, getAllOrders, getOrderById,
│   │                              # updateOrderStatus
│   ├── middleware/
│   │   ├── check-auth.ts          # Cookie/JWT verification + silent token refresh
│   │   ├── check-role.ts          # checkRole("admin") guard factory
│   │   ├── multer.ts              # memoryStorage, image-only filter, 5 MB limit
│   │   ├── validate.ts            # Zod schema validation → 400 with joined issue messages
│   │   └── rate-limit.ts          # authLimiter (5/min for auth), apiWriteLimiter (30/min for writes)
│   ├── models/
│   │   ├── user.model.ts          # name, email (unique), password, role
│   │   ├── product.model.ts       # product + embedded image/size subdocuments
│   │   ├── cart.model.ts          # one cart per user with embedded line items
│   │   └── order.model.ts         # order + embedded product/delivery subdocuments
│   ├── schemas/                   # Zod request schemas
│   │   ├── register.ts, login.ts, forgot-password.schema.ts, reset-password.schema.ts
│   │   ├── profile.ts, place-order.schema.ts, create-product.schema.ts
│   │   ├── cart.ts, order.ts      # cart item/bulk/update, order/stripe verify/status
│   │   └── index.ts               # re-exports every schema
│   ├── routes/
│   │   ├── user.route.ts          # /api/v1/auth/* and /api/v1/users/*
│   │   ├── product.route.ts       # /api/v1/products
│   │   ├── cart.route.ts          # /api/v1/cart
│   │   ├── order.route.ts         # /api/v1/orders and /api/v1/webhook
│   │   └── health.route.ts        # /api/v1/health (DB state + uptime)
│   ├── services/
│   │   ├── cart.service.ts       # cart business logic (add/update/remove/bulk)
│   │   ├── order.service.ts      # order business logic (create/stripe/verify/update)
│   │   ├── product.service.ts    # product business logic (CRUD/search/stock)
│   │   └── user.service.ts       # user business logic (register/login/get/update)
│   ├── types/
│   │   ├── index.ts               # Domain interfaces, request body types, enums
│   │   └── express.d.ts           # `Request.user` augmentation
│   └── utils/
│       ├── jwt.ts                 # createToken(user, res), removeToken(res)
│       ├── email.ts               # Resend HTTP client + sendEmailQuiet (log-only failures)
│       └── email-templates.ts     # HTML templates (reset password, welcome)
├── tests/
│   ├── controllers/               # Controller unit tests (user/product/cart/order/webhook)
│   ├── services/                  # forgot/reset password service tests
│   ├── middleware/                # checkAuth / checkRole tests
│   ├── utils/                     # JWT + email template tests
│   ├── cors.test.ts               # CORS allow-list tests
│   ├── helpers/mockExpress.ts     # Chainable req/res mocks
│   └── setupEnv.ts                # Deterministic env for the test process
├── docs/                          # API reference, architecture, testing guide
├── jest.config.mjs                # Jest configuration (ts-jest, coverage, mocks)
├── tsconfig.json                  # Application build configuration (NodeNext → dist/)
├── tsconfig.jest.json             # CommonJS test/typecheck configuration
├── vercel.json                    # Serverless deployment mapping
└── .env.example                   # Required environment variables template
```

> The `docs/` directory added alongside this README contains:
> [`API.md`](docs/API.md) (endpoint reference), [`ARCHITECTURE.md`](docs/ARCHITECTURE.md)
> (design and request flows) and [`TESTING.md`](docs/TESTING.md) (test strategy).

---

## Getting started

### Prerequisites

- **Node.js 18 or newer** and pnpm.
- A **MongoDB** connection string — a local `mongod` instance or a MongoDB Atlas cluster.
- A **Cloudinary** account (cloud name, API key, API secret) for product image uploads.
- A **Stripe** account with a secret key for online payments (test mode keys are sufficient).

### Installation

```bash
# in the repository root
pnpm install
```

### Configuration

```bash
cp .env.example .env
# then edit .env and fill in every value (see the table below)
```

### Run the development server

```bash
pnpm dev
# → Database connected
# → Server running on port 8500
```

Verify the service is up:

```bash
curl http://localhost:8500/
# {"success":true,"service":"Rupaka API","version":"1.0.0","endpoints":[...]}
```

### Build and run for production

```bash
pnpm build         # lint + typecheck + tsc -p tsconfig.json → dist/
pnpm start         # node dist/index.js
```

> The application connects to MongoDB as a side effect of importing `src/app.ts`. If
> `DATABASE_URI` is missing or unreachable, the process still starts but logs the connection error
> and every database-backed endpoint will fail.

## Environment variables

| Variable                   | Required                | Example                            | Description                                                                              |
| -------------------------- | ----------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `PORT`                     | no                      | `8500`                             | HTTP port for `pnpm dev` / `pnpm start`. Defaults to `8500`.                           |
| `NODE_ENV`                 | recommended             | `development`                      | `production` enables `secure`, `httpOnly`, `sameSite=none` cookies.                      |
| `CLIENT_URL`               | yes (production)        | `http://localhost:5173`            | Comma-separated CORS allow-list. Requests without an `Origin` header are always allowed. |
| `ORIGIN`                   | yes for Stripe          | `http://localhost:5173`            | Frontend origin used to build Stripe `success_url` and `cancel_url`.                     |
| `DATABASE_URI`             | yes                     | `mongodb://127.0.0.1:27017/rupaka` | MongoDB connection string.                                                               |
| `CLOUDINARY_CLOUD_NAME`    | yes                     | `my-cloud`                         | Cloudinary cloud name.                                                                   |
| `CLOUDINARY_API_KEY`       | yes                     | `1234567890`                       | Cloudinary API key.                                                                      |
| `CLOUDINARY_API_SECRET`    | yes                     | `••••••`                           | Cloudinary API secret.                                                                   |
| `JWT_SECRET`               | yes                     | `long-random-string`               | Signing key for the 5-minute access token.                                               |
| `JWT_REFRESH_TOKEN_SECRET` | yes                     | `another-random-string`            | Signing key for the 30-day refresh token.                                                |
| `RAJAONGKIR_API_KEY`       | yes for shipping        | `your-api-key`                     | RajaOngkir V2 (Komerce) API key.                                                         |
| `RAJAONGKIR_BASE_URL`      | no                      | `https://rajaongkir.komerce.id/api/v1` | RajaOngkir V2 base URL.                                                              |
| `RAJAONGKIR_ORIGIN_ID`     | yes for shipping        | `8509`                             | Origin subdistrict ID (Klapanunggal, Bogor, Jawa Barat).                                 |
| `RAJAONGKIR_COURIERS`      | no                      | `jne:jnt:sicepat`                  | Colon-separated courier list for rate calculations.                                      |
| `MIDTRANS_SERVER_KEY`      | yes for online payments | `SB-Mid-server-...`                | Midtrans Server Key for Snap redirect, status checks, and webhook SHA-512 verification. |
| `MIDTRANS_IS_PRODUCTION`   | no                      | `false`                            | Set `true` for Midtrans production endpoints, `false` for sandbox.                       |
| `RESEND_API_KEY`           | optional (emails)       | `re_...`                           | Resend API key for transactional email (password reset). Missing key logs and skips.     |
| `EMAIL_FROM`               | optional (emails)       | `Rupaka <no-reply@mail.fauki.com>` | From address for transactional email.                                                   |

> Never commit a populated `.env`. `.env.example` is the documented template and only contains
> placeholder values.

---

## Available scripts

| Script                    | Command                                   | Description                                                     |
| ------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| `pnpm dev`                | `tsx watch src/index.ts`                  | Start the API with hot reload on port `8500`.                   |
| `pnpm build`              | `pnpm lint && pnpm typecheck && tsc -p tsconfig.json` | Lint, type-check, and emit JavaScript to `dist/`.        |
| `pnpm start`              | `node dist/index.js`                      | Run the compiled build (requires `pnpm build` first).          |
| `pnpm typecheck`          | `tsc -p tsconfig.json --noEmit`           | Type-check application sources only.                            |
| `pnpm typecheck:tests`    | `tsc -p tsconfig.jest.json --noEmit`      | Type-check `src/` **and** `tests/` with the Jest configuration. |
| `pnpm lint`               | `eslint src/ --max-warnings 0`           | Lint application sources.                                       |
| `pnpm lint:fix`           | `eslint src/ --fix`                       | Lint and auto-fix.                                              |
| `pnpm format`             | `prettier --check src/`                  | Check formatting.                                              |
| `pnpm format:fix`         | `prettier --write src/`                  | Apply formatting.                                             |
| `pnpm test`                | `cross-env NODE_ENV=test jest`            | Run the Jest suite once.                                        |
| `pnpm test:coverage`      | `cross-env NODE_ENV=test jest --coverage` | Run the suite and print a coverage table for `src/**/*.ts`.     |

Recommended pre-commit gate:

```bash
pnpm typecheck && pnpm typecheck:tests && pnpm test
```

---

## API overview

All endpoints are mounted under `/api/v1`. `GET /` returns a small JSON liveness payload describing
the service and its route groups.

| Group    | Base path          | Auth     | Endpoints                                                                                                         |
| -------- | ------------------ | -------- | ----------------------------------------------------------------------------------------------------------------- |
| Auth     | `/api/v1/auth`     | Mixed    | `POST /register`, `POST /login`, `POST /forgot-password`, `POST /reset-password`, `POST /logout`                  |
| Users    | `/api/v1/users`    | Required | `GET /me`, `PUT /profile`                                                                                          |
| Products | `/api/v1/products` | Mixed    | `POST /`, `GET /`, `GET /:id`, `PUT /:id`, `DELETE /:id`                                                          |
| Cart     | `/api/v1/cart`     | Required | `POST /` (single or bulk body), `GET /`, `PUT /`, `DELETE /products/:productId/:size`                               |
| Shipping | `/api/v1/shipping` | Public   | `GET /destinations?search=...`, `POST /rates`                                                                      |
| Orders   | `/api/v1/orders`   | Required | `POST /`, `GET /`, `GET /all`, `GET /:orderId`, `GET /:orderId/payment-status`, `GET /:orderId/tracking`, `PUT /:orderId` |
| Webhook  | `/api/v1/webhooks/midtrans` | SHA-512 signature | `POST /` — Midtrans payment notification webhook (JSON body)                                     |
| Health   | `/api/v1/health`   | Public   | `GET /` — database connection state + uptime                                                                       |

Roles:

- **Public** — no guard.
- **Auth** — `checkAuth` (valid `token` cookie, or a valid `refreshToken` cookie which also issues
  a fresh access token).
- **Admin** — `checkAuth` + `checkRole("admin")`. Only product writes use this guard.

See [`docs/API.md`](docs/API.md) for request/response examples, query parameters and every error
case.

### Quick example

```bash
# Register, then capture the cookies issued on login
curl -c cookies.txt -X POST http://localhost:8500/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Admin","email":"admin@rupaka.test","password":"password123"}'

curl -c cookies.txt -X POST http://localhost:8500/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@rupaka.test","password":"password123"}'

# Authenticated read
curl -b cookies.txt http://localhost:8500/api/v1/users/me

# Public catalog read with filtering and pagination
curl "http://localhost:8500/api/v1/products?category=Men&sortBy=price&sortOrder=asc&page=1&limit=12"
```

## Authentication model

```text
POST /users/login
      │  verify email + bcrypt password
      ▼
createToken(user, res)
      ├── cookie "token"        : JWT { id }, 5 minutes,  path=/
      └── cookie "refreshToken" : JWT { id }, 30 days,   path=/
                                   (httpOnly + secure + sameSite=none in production)
```

- **Cookie flags** — in development cookies use `sameSite=lax` and are readable by JavaScript so
  the app works over plain HTTP on `localhost`. With `NODE_ENV=production` they become `httpOnly`,
  `secure` and `sameSite=none`, which is required for a cross-site frontend on a different domain.
- **Access-token renewal** — `checkAuth` first tries the `token` cookie. Because the cookie and the
  JWT both expire after 5 minutes, an expired session normally means the browser dropped the cookie
  and sent only `refreshToken`; `checkAuth` then verifies it, reloads the user and issues a new
  `token` cookie before the request continues. A _present but invalid_ access token returns
  `403 Invalid token` instead.
- **Authorization** — `checkAuth` attaches the hydrated Mongoose document to `req.user`
  (typed through `src/types/express.d.ts`). `checkRole("admin")` compares `req.user.role` and
  returns `403` when it does not match.
- **Password storage** — `bcrypt.hash(password, 10)`; password hashes are never returned by
  register/login/profile/update responses.
- **Logout** — `DELETE /users/logout` clears both cookies via `removeToken(res)`.

> There is no public "create admin" endpoint. Promote a user by updating the `role` field in
> MongoDB (`db.users.updateOne({ email: "..." }, { $set: { role: "admin" } })`).

---

## Data models

```text
User ────────────────┐
  _id, name, email   │ 1:1
  password, role     ▼
                    Cart ── products[] ──► Product (ref)
                                         line item: { product, quantity, size }

User ── 1:N ──► Order ── products[] ──► Product (ref)
                 │        line item: { product, quantity, size }
                 └── deliveryData { fullName, phone, email, street?, city, state,
                                     zipCode?, country? }
```

| Model     | Collection | Key fields                                                                                                         | Notes                                                                                         |
| --------- | ---------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `User`    | `users`    | `name`, `email` (unique), `password`, `role`, `resetPasswordToken`, `resetPasswordExpires`                        | `role` enum `user`\|`admin`, default `user`; timestamps.                                      |
| `Product` | `products` | `name`, `description`, `price`, `image[]`, `category`, `subCategory`, `sizes[]`, `sold`                            | `image[]` = `{ public_id, url }`; `sizes[]` = `{ size, quantity }`; `sold` defaults to `0`.   |
| `Cart`    | `carts`    | `user` (ref), `products[]`                                                                                         | One cart per user, created lazily on first add; line items deduplicated by `(product, size)`. |
| `Order`   | `orders`   | `user`, `products[]`, `amount`, `deliveryFee`, `totalAmount`, `status`, `deliveryData`, `paymentMethod`, `payment` | `paymentMethod` enum `cod`\|`online`; `status` default `Placed`.                              |

**Order statuses:** `Unpaid`, `Placed`, `Processing`, `Shipped`, `Delivered`, `Cancelled`,
`Returned`.

**Money fields:** stored as plain numbers in IDR. Stripe line items multiply the stored price by
`100` because Stripe expects the smallest currency unit.

---

## Error handling conventions

Every handler wraps its body in `try/catch` and responds with a JSON envelope:

```jsonc
// Success
{ "success": true, "message": "Product added", "product": { /* ... */ } }

// Failure
{ "success": false, "message": "Product not found" }

// Failure with diagnostics (5xx paths)
{ "success": false, "message": "Add Product Failed", "error": "…" }
```

| Status | When it is used                                                                                                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `200`  | Successful read/update/login/logout; `GET /cart` with no cart still returns `200` with `cart.products: []`.                                                                              |
| `201`  | User registered, product created, order created.                                                                                                                                         |
| `400`  | Validation failures: duplicate email, invalid email, short password, missing body fields, unavailable size/quantity, unavailable products, invalid order status, wrong payment endpoint. |
| `401`  | `checkAuth` found no cookie, or the token referenced a deleted user.                                                                                                                     |
| `403`  | Invalid/expired _present_ access token, or role mismatch from `checkRole`.                                                                                                               |
| `404`  | Missing product, cart, cart line item, order or user.                                                                                                                                    |
| `500`  | Unhandled exceptions; the message is prefixed with the operation name and the raw message is included in `error`.                                                                        |

Notes:

- `POST /order/cod` and `POST /order/stripe` reject a mismatched `paymentMethod` with `400`, so a
  client cannot silently fall into the wrong payment flow.
- Unavailable stock is reported per line item under `unavailableProducts` so the UI can render which
  product/size failed.
- Errors are logged to the console (`console.log` / `console.error`) and surfaced to Morgan logs.

## Testing

|           |                                                                                  |
| --------- | -------------------------------------------------------------------------------- |
| Runner    | Jest 29 (`testEnvironment: node`)                                                |
| Transform | `ts-jest` with `tsconfig.jest.json`, `isolatedModules: true`                     |
| Locations | `tests/**/*.test.ts` (`roots: <rootDir>/tests`)                                  |
| Env       | `tests/setupEnv.ts` sets `NODE_ENV=test` and dummy credentials before any import |
| Coverage  | `collectCoverageFrom: src/**/*.ts` (excludes `src/index.ts` and `src/types/**`)  |

Current status: **12 suites, 88 tests passing**.

```bash
pnpm test               # run once
pnpm test:coverage      # run with coverage table
```

Test suites:

| Suite                                          | Covers                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `tests/controllers/user.controller.test.ts`    | Register/login validation, password hashing, profile read/update, logout               |
| `tests/controllers/product.controller.test.ts` | CRUD, search/filter/sort/pagination, Cloudinary rollback                               |
| `tests/controllers/cart.controller.test.ts`    | Add/bulk add/update/remove, stock validation, cart creation                            |
| `tests/controllers/order.controller.test.ts`   | Order creation, stock validation, verification, admin listing, status updates          |
| `tests/controllers/webhook.test.ts`            | Midtrans webhook handler and signature error forwarding                                |
| `tests/services/midtrans.service.test.ts`      | Snap redirect creation, SHA-512 signature check, status mapping                        |
| `tests/services/shipping.service.test.ts`      | RajaOngkir V2 destination search, rate calculation, caching, validation                |
| `tests/services/user.service.forgot.test.ts`  | Forgot-password token issuance and email dispatch                                      |
| `tests/services/user.service.reset.test.ts`   | Reset-password token verification and password update                                  |
| `tests/middleware/check-auth.test.ts`          | Missing cookies, valid access token, refresh flow, invalid token                       |
| `tests/middleware/check-role.test.ts`          | Role guard allow/deny                                                                  |
| `tests/utils/jwt.test.ts`                      | Cookie issuance and removal                                                            |
| `tests/utils/email-templates.test.ts`          | Reset-password/welcome template rendering                                              |
| `tests/cors.test.ts`                           | CORS allow-list behaviour in dev and production                                        |

See [`docs/TESTING.md`](docs/TESTING.md) for the mocking strategy and a template for new tests.

---

## Deployment

The repository ships a `vercel.json` that builds `src/index.ts` with `@vercel/node` and routes every
path to it:

```json
{
  "version": 2,
  "builds": [{ "src": "src/index.ts", "use": "@vercel/node" }],
  "routes": [{ "src": "/(.*)", "dest": "src/index.ts" }]
}
```

Deployment checklist:

1. Add every variable from [Environment variables](#environment-variables) to the hosting
   provider's dashboard. Set `NODE_ENV=production`.
2. Set `CLIENT_URL=https://rupaka.fauki.com` (comma-separate additional trusted origins if needed).
   When unset in production, CORS defaults to this storefront; an existing value overrides the default.
3. Set `ORIGIN=https://rupaka.fauki.com` for Stripe redirects (`/success`, `/cart`).
4. Use a MongoDB Atlas cluster that allows connections from the hosting provider's egress IPs.
5. Because production cookies are `secure` + `sameSite=none`, the API **must** be served over HTTPS
   and the frontend must call it with `withCredentials: true`.
6. Rebuild after changing `vercel.json` or `tsconfig.json`.

For a traditional Node host (Render, Railway, Fly.io, a VM):

```bash
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=production node dist/index.js
```

---

## Known limitations

These are deliberate trade-offs or open items in the current implementation; they are documented so
contributors do not mistake them for accidental behaviour.

- **Order routes are auth-only, not admin-only.** `GET /order`, `GET /order/:orderId` and
  `PUT /order/:orderId` are protected by `checkAuth` only. The frontend hides the admin screens, but
  a logged-in customer can reach those endpoints directly. Adding `checkRole("admin")` is the
  intended hardening step.
- **Online payments do not decrement inventory.** `POST /order/stripe` validates availability when
  creating the session, but stock (`sizes[].quantity` / `sold`) is only adjusted by the COD flow.
- **No duplicate-order guard for Stripe.** If the success page is refreshed, `verify-stripe` runs
  again; it is idempotent for status/payment flags but re-clears the cart.
- **Zero-quantity updates are rejected.** `PUT /cart/update` requires a truthy `quantity`, so `0`
  returns `400`; removal must go through `DELETE /cart/remove/:productId/:size`.
- **No cart uniqueness index.** `Cart.findOne({ user })` assumes one cart per user; a unique index on
  `user` would enforce it at the database level.
- **Request schema validation** — all write endpoints use the `validate` middleware (`src/middleware/validate.ts`);
  bodies are parsed with Zod schemas (`src/schemas/`) and rejected with 400 and joined error messages
  when invalid.
- **No global error handler / 404 handler.** Unknown routes fall through to Express's default HTML
  response, and unhandled async errors are handled per controller.
- **`connectDb()` swallows connection errors.** Startup logs the failure without exiting, which is
  convenient in serverless environments but can hide misconfiguration locally.
- **Legacy Cloudinary folder.** Product images uploaded before the Rupaka rename still live in the
  `tokobaju/products` folder and keep working because the stored URLs are absolute. Every new upload
  (create _and_ update) goes to `rupaka/products`; migrating the old assets is an optional Cloudinary
  bulk-rename.
- **`updateProduct` response omits `_id`.** The transformed product payload has no `_id`, so clients
  that replace a list item from this response lose the identifier.

---

## Documentation index

| Document                                                                        | Contents                                                                                          |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [`docs/API.md`](docs/API.md)                                                    | Full endpoint reference: auth requirements, bodies, query params, responses, errors               |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                                  | Layering, request lifecycle, token refresh, cart and checkout flows, image pipeline, design notes |
| [`docs/TESTING.md`](docs/TESTING.md)                                            | Jest configuration, test layout, mocking patterns, how to add tests                               |
| [Frontend repository](https://github.com/faukirijatul/ecommerce-frontend-react) | React storefront and admin console that consumes this API                                         |

---

## License

ISC — see `package.json`. The project is provided for learning and portfolio purposes.
