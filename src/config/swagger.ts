const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
});

const jsonResponse = (description: string, schema: object) => ({
  description,
  content: {
    'application/json': { schema },
  },
});

const authRefs = [{ cookieAuth: [] }];
const noAuth: object[] = [];

export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Rupaka API',
    version: '1.0.0',
    description:
      'REST API for the Rupaka e-commerce store. Authentication uses the `token` and `refreshToken` cookies set on login.',
  },
  servers: [{ url: '/api/v1', description: 'Current server' }],
  tags: [{ name: 'Users' }, { name: 'Products' }, { name: 'Cart' }, { name: 'Orders' }, { name: 'Shipping' }],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'token',
        description:
          'Falls back to the `refreshToken` cookie when `token` is expired and reissues only a new `token` cookie without rotating `tokenVersion` (so concurrent requests do not race). `tokenVersion` is incremented on password reset.',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
          error: {
            type: 'string',
            description: 'Raw exception message (5xx in non-production environments only)',
          },
        },
      },
      Role: { type: 'string', enum: ['user', 'admin'] },
      OrderStatus: {
        type: 'string',
        enum: ['Unpaid', 'Placed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'],
      },
      PaymentMethod: { type: 'string', enum: ['cod', 'online'] },
      User: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { $ref: '#/components/schemas/Role' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Image: {
        type: 'object',
        properties: {
          public_id: { type: 'string' },
          url: { type: 'string', format: 'uri' },
        },
      },
      SizeStock: {
        type: 'object',
        properties: {
          size: { type: 'string', example: 'M' },
          quantity: { type: 'integer', example: 10 },
        },
      },
      ProductSummary: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          price: { type: 'number' },
          image: {
            type: 'array',
            items: { $ref: '#/components/schemas/Image' },
          },
          sold: { type: 'integer' },
          category: { type: 'string' },
          subCategory: { type: 'string' },
        },
      },
      Product: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          price: { type: 'number' },
          image: {
            type: 'array',
            items: {
              type: 'object',
              properties: { url: { type: 'string', format: 'uri' } },
            },
          },
          category: { type: 'string' },
          subCategory: { type: 'string' },
          sizes: {
            type: 'array',
            items: { $ref: '#/components/schemas/SizeStock' },
          },
          sold: { type: 'integer' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          currentPage: { type: 'integer' },
          totalPages: { type: 'integer' },
          totalProducts: { type: 'integer' },
          limit: { type: 'integer' },
        },
      },
      CartItem: {
        type: 'object',
        properties: {
          product: {
            type: 'object',
            properties: {
              _id: { type: 'string' },
              name: { type: 'string' },
              price: { type: 'number' },
              image: {
                type: 'array',
                items: { $ref: '#/components/schemas/Image' },
              },
              category: { type: 'string' },
              subCategory: { type: 'string' },
            },
          },
          size: { type: 'string' },
          quantity: { type: 'integer' },
        },
      },
      Cart: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          user: { type: 'string' },
          products: {
            type: 'array',
            items: { $ref: '#/components/schemas/CartItem' },
          },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      OrderLineItem: {
        type: 'object',
        properties: {
          product: { type: 'string', description: 'Product ObjectId' },
          quantity: { type: 'integer' },
          size: { type: 'string' },
        },
      },
      DeliveryData: {
        type: 'object',
        required: ['fullName', 'phone', 'email', 'street', 'city', 'state', 'zipCode', 'country'],
        properties: {
          fullName: { type: 'string', example: 'Budi Santoso' },
          phone: { type: 'string', example: '+6281234567890' },
          email: { type: 'string', format: 'email' },
          street: { type: 'string' },
          city: { type: 'string' },
          state: { type: 'string' },
          zipCode: { type: 'string' },
          country: { type: 'string', example: 'Indonesia' },
        },
      },
      OrderCreateRequest: {
        type: 'object',
        required: ['paymentMethod', 'products', 'amount', 'deliveryFee', 'totalAmount', 'deliveryData'],
        properties: {
          paymentMethod: { $ref: '#/components/schemas/PaymentMethod' },
          products: {
            type: 'array',
            items: { $ref: '#/components/schemas/OrderLineItem' },
          },
          amount: { type: 'number', description: 'Subtotal of all line items' },
          deliveryFee: { type: 'number' },
          totalAmount: { type: 'number', description: 'amount + deliveryFee' },
          deliveryData: { $ref: '#/components/schemas/DeliveryData' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          user: { type: 'string' },
          products: {
            type: 'array',
            items: { $ref: '#/components/schemas/OrderLineItem' },
          },
          amount: { type: 'number' },
          deliveryFee: { type: 'number' },
          totalAmount: { type: 'number' },
          deliveryData: { $ref: '#/components/schemas/DeliveryData' },
          paymentMethod: { $ref: '#/components/schemas/PaymentMethod' },
          status: { $ref: '#/components/schemas/OrderStatus' },
          payment: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        tags: ['Users'],
        summary: 'Create an account',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Budi Santoso' },
                  email: {
                    type: 'string',
                    format: 'email',
                    example: 'budi@example.com',
                  },
                  password: {
                    type: 'string',
                    minLength: 8,
                    example: 'password123',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': jsonResponse('User registered', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Register successful' },
              user: { $ref: '#/components/schemas/User' },
            },
          }),
          '400': errorResponse('Duplicate email, invalid email, name too short, or invalid password'),
          '500': errorResponse('Register failed'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Users'],
        summary: 'Authenticate and set auth cookies',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Login successful; `token` and `refreshToken` cookies are set', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Login successful' },
              user: { $ref: '#/components/schemas/User' },
            },
          }),
          '400': errorResponse('Invalid email or password'),
          '500': errorResponse('Login failed'),
        },
      },
    },

    '/auth/forgot-password': {
      post: {
        tags: ['Users'],
        summary: 'Send password reset email',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'user@example.com' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Generic success message to prevent email enumeration', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: {
                type: 'string',
                example: 'If an account exists with that email, a reset link has been sent',
              },
            },
          }),
          '400': errorResponse('Invalid email address'),
        },
      },
    },

    '/auth/reset-password': {
      post: {
        tags: ['Users'],
        summary: 'Reset password with token',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'password'],
                properties: {
                  token: { type: 'string', example: 'abc123xyz' },
                  password: { type: 'string', minLength: 8, example: 'newpass123' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Password reset successful', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Password reset successful' },
            },
          }),
          '400': errorResponse('Invalid or expired reset token'),
        },
      },
    },

    '/users/me': {
      get: {
        tags: ['Users'],
        summary: "Get the current user's profile",
        security: authRefs,
        responses: {
          '200': jsonResponse('Profile', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              user: { $ref: '#/components/schemas/User' },
            },
          }),
          '400': errorResponse('User not found'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Invalid token'),
        },
      },
    },
    '/users/profile': {
      put: {
        tags: ['Users'],
        summary: 'Update own profile',
        description: 'All fields are optional. Sending no recognised field returns 400.',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 6 },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('User updated', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'User updated successfully' },
              user: { $ref: '#/components/schemas/User' },
            },
          }),
          '400': errorResponse('Validation failure or no update data'),
          '404': errorResponse('User not found'),
          '500': errorResponse('Update user failed'),
        },
      },
    },
    '/auth/session': {
      get: {
        tags: ['Users'],
        summary: 'Check the current authentication session',
        description:
          'Always returns 200 OK. Returns `authenticated: true` and the current `user` when a valid session cookie is present, or `authenticated: false` and `user: null` otherwise.',
        security: noAuth,
        responses: {
          '200': jsonResponse('Session status', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              authenticated: { type: 'boolean' },
              user: {
                allOf: [{ $ref: '#/components/schemas/User' }],
                nullable: true,
              },
            },
          }),
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Users'],
        summary: 'Clear auth cookies',
        security: authRefs,
        responses: {
          '200': jsonResponse('Logout successful', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Logout successful' },
            },
          }),
          '401': errorResponse('Unauthorized'),
        },
      },
    },
    '/products': {
      get: {
        tags: ['Products'],
        summary: 'List products',
        security: noAuth,
        parameters: [
          {
            name: 'search',
            in: 'query',
            schema: { type: 'string' },
            description: 'Case-insensitive match on name and description',
          },
          {
            name: 'category',
            in: 'query',
            schema: { type: 'array', items: { type: 'string' } },
            style: 'form',
            explode: true,
            description: 'Repeatable; e.g. `?category=Men&category=Women`',
          },
          {
            name: 'subCategory',
            in: 'query',
            schema: { type: 'array', items: { type: 'string' } },
            style: 'form',
            explode: true,
            description: 'Repeatable',
          },
          {
            name: 'sortBy',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['price', 'sold', 'createdAt'],
              default: 'createdAt',
            },
          },
          {
            name: 'sortOrder',
            in: 'query',
            schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', minimum: 1, default: 1 },
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
          },
        ],
        responses: {
          '200': jsonResponse('Product list', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              products: {
                type: 'array',
                items: { $ref: '#/components/schemas/ProductSummary' },
              },
              pagination: { $ref: '#/components/schemas/Pagination' },
            },
          }),
          '500': errorResponse('Failed to get all products'),
        },
      },
      post: {
        tags: ['Products'],
        summary: 'Create a product (admin)',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['name', 'description', 'price', 'category', 'subCategory', 'sizes', 'images'],
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  price: {
                    type: 'string',
                    description: 'Numeric value sent as text',
                  },
                  category: { type: 'string', example: 'Men' },
                  subCategory: { type: 'string', example: 'Topwear' },
                  sizes: {
                    type: 'string',
                    description: 'JSON array string',
                    example: '[{"size":"M","quantity":5}]',
                  },
                  images: {
                    type: 'array',
                    maxItems: 5,
                    items: { type: 'string', format: 'binary' },
                    description: 'Image files (`image/*`, max 5 MB each)',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': jsonResponse('Product created', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Product added' },
              product: { $ref: '#/components/schemas/Product' },
            },
          }),
          '400': errorResponse('Image is required'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Invalid token or insufficient role'),
          '500': errorResponse('Add product failed'),
        },
      },
    },
    '/products/{id}': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        tags: ['Products'],
        summary: 'Get product details',
        security: noAuth,
        responses: {
          '200': jsonResponse('Product found', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Product found' },
              product: { $ref: '#/components/schemas/Product' },
            },
          }),
          '404': errorResponse('Product not found'),
          '500': errorResponse('Server error (also returned for a malformed ObjectId)'),
        },
      },
      put: {
        tags: ['Products'],
        summary: 'Update a product (admin)',
        description:
          'All text fields are optional. `existingImages` lists `public_id`s to keep; omitting it deletes all existing images.',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  price: { type: 'string' },
                  category: { type: 'string' },
                  subCategory: { type: 'string' },
                  sizes: { type: 'string', description: 'JSON array string' },
                  existingImages: {
                    type: 'array',
                    items: { type: 'string' },
                    description: '`public_id` values of images to keep',
                  },
                  images: {
                    type: 'array',
                    maxItems: 5,
                    items: { type: 'string', format: 'binary' },
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Product updated', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string', example: 'Product updated' },
              product: { type: 'object' },
            },
          }),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Invalid token or insufficient role'),
          '404': errorResponse('Product not found'),
          '500': errorResponse('Update product failed'),
        },
      },
      delete: {
        tags: ['Products'],
        summary: 'Delete a product (admin)',
        description: 'Also deletes every referenced Cloudinary asset.',
        security: authRefs,
        responses: {
          '200': jsonResponse('Product deleted', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Product deleted' },
              product: { $ref: '#/components/schemas/Product' },
            },
          }),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Invalid token or insufficient role'),
          '404': errorResponse('Product not found'),
          '500': errorResponse('Delete product failed'),
        },
      },
    },
    '/cart': {
      get: {
        tags: ['Cart'],
        summary: "Get the current user's cart",
        security: authRefs,
        responses: {
          '200': jsonResponse('Cart (`cart.products` is empty when no cart exists yet)', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              cart: { $ref: '#/components/schemas/Cart' },
            },
          }),
          '401': errorResponse('Unauthorized'),
          '500': errorResponse('Get cart failed'),
        },
      },
      post: {
        tags: ['Cart'],
        summary: 'Add item(s) to the cart',
        description: 'Use `action: "add"` for a single item or `action: "bulk-add"` for multiple items.',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['action'],
                properties: {
                  action: { type: 'string', enum: ['add', 'bulk-add'] },
                  productId: { type: 'string' },
                  size: { type: 'string', example: 'M' },
                  quantity: { type: 'integer', example: 2 },
                  products: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['productId', 'size', 'quantity'],
                      properties: {
                        productId: { type: 'string' },
                        name: { type: 'string' },
                        size: { type: 'string' },
                        quantity: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Product added to cart', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Product added to cart' },
              cart: { $ref: '#/components/schemas/Cart' },
            },
          }),
          '400': errorResponse('Missing fields, size not available, or not enough stock'),
          '401': errorResponse('Unauthorized'),
          '404': errorResponse('Product not found'),
          '500': errorResponse('Failed add to cart'),
        },
      },
      put: {
        tags: ['Cart'],
        summary: "Set a line item's quantity",
        description:
          '`quantity` must be greater than 0. To remove a line, use `DELETE /cart/products/{productId}/{size}`.',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['action', 'productId', 'size', 'quantity'],
                properties: {
                  action: { type: 'string', enum: ['update'] },
                  productId: { type: 'string' },
                  size: { type: 'string' },
                  quantity: { type: 'integer', minimum: 1 },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Cart updated', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Cart updated' },
              cart: { $ref: '#/components/schemas/Cart' },
            },
          }),
          '400': errorResponse('Missing fields or not enough stock'),
          '401': errorResponse('Unauthorized'),
          '404': errorResponse('Cart, product, or cart line not found'),
          '500': errorResponse('Failed to update cart'),
        },
      },
    },
    '/cart/products/{productId}/{size}': {
      delete: {
        tags: ['Cart'],
        summary: 'Remove one line item from the cart',
        security: authRefs,
        parameters: [
          {
            name: 'productId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
          {
            name: 'size',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': jsonResponse('Product removed from cart', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string', example: 'Product removed from cart' },
              cart: { $ref: '#/components/schemas/Cart' },
            },
          }),
          '400': errorResponse('Product ID and size are required'),
          '401': errorResponse('Unauthorized'),
          '404': errorResponse('Cart or cart line not found'),
        },
      },
    },
    '/orders': {
      get: {
        tags: ['Orders'],
        summary: "List the current user's orders",
        description: 'Newest first, with products populated.',
        security: authRefs,
        responses: {
          '200': jsonResponse('Orders (may be empty)', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              count: { type: 'integer' },
              orders: {
                type: 'array',
                items: { $ref: '#/components/schemas/Order' },
              },
            },
          }),
          '401': errorResponse('Unauthorized'),
          '500': errorResponse('Failed to retrieve orders'),
        },
      },
      post: {
        tags: ['Orders'],
        summary: 'Create an order',
        description:
          'Place a new order. Use `paymentMethod: "cod"` for COD or `paymentMethod: "online"` for Midtrans Snap redirect checkout.',
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/OrderCreateRequest' },
            },
          },
        },
        responses: {
          '201': jsonResponse('Order created', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: {
                type: 'string',
                example: 'Order created successfully',
              },
              order: { $ref: '#/components/schemas/Order' },
            },
          }),
          '400': errorResponse('Wrong payment method, no products, or unavailable products'),
          '401': errorResponse('Unauthorized'),
          '500': errorResponse('Create order failed'),
        },
      },
    },
    '/orders/all': {
      get: {
        tags: ['Orders'],
        summary: 'List all orders (admin)',
        description:
          'Paginated and filterable list of all orders. Supports query params: page, limit, status, paymentMethod, payment, userId, sortBy, sortOrder.',
        security: authRefs,
        parameters: [
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', minimum: 1 },
            description: 'Page number (default 1)',
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100 },
            description: 'Items per page (default 10, max 100)',
          },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string' },
            description: 'Filter by status (Unpaid, Placed, Processing, Shipped, Delivered, Cancelled, Returned)',
          },
          {
            name: 'paymentMethod',
            in: 'query',
            schema: { type: 'string' },
            description: 'Filter by paymentMethod (cod or online)',
          },
          {
            name: 'payment',
            in: 'query',
            schema: { type: 'string' },
            description: 'Filter by payment status (true or false)',
          },
          {
            name: 'userId',
            in: 'query',
            schema: { type: 'string' },
            description: 'Filter by user ID',
          },
          {
            name: 'sortBy',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['createdAt', 'totalAmount', 'status'],
              default: 'createdAt',
            },
            description: 'Field to sort by (default createdAt)',
          },
          {
            name: 'sortOrder',
            in: 'query',
            schema: { type: 'string', enum: ['asc', 'desc'] },
            description: 'Sort direction (default desc)',
          },
        ],
        responses: {
          '200': jsonResponse('All orders (paginated)', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              total: { type: 'integer' },
              page: { type: 'integer' },
              pages: { type: 'integer' },
              limit: { type: 'integer' },
              count: { type: 'integer' },
              orders: {
                type: 'array',
                items: { $ref: '#/components/schemas/Order' },
              },
            },
          }),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Forbidden (admin role required)'),
          '500': errorResponse('Failed to retrieve orders'),
        },
      },
    },
    '/orders/{orderId}/payment-status': {
      parameters: [
        {
          name: 'orderId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      get: {
        tags: ['Orders'],
        summary: 'Check and sync Midtrans payment status (owner or admin)',
        description:
          'Called by the frontend success page. If the order is still unpaid, queries Midtrans Status API and atomically updates payment status, cart, and stock when paid.',
        security: authRefs,
        responses: {
          '200': jsonResponse('Payment status', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              paymentState: { type: 'string', enum: ['paid', 'pending', 'failed'] },
              order: { $ref: '#/components/schemas/Order' },
            },
          }),
          '400': errorResponse('Invalid order ID'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Forbidden (not the order owner or admin)'),
          '404': errorResponse('Order not found'),
        },
      },
    },
    '/orders/{orderId}/tracking': {
      parameters: [
        {
          name: 'orderId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      get: {
        tags: ['Shipping'],
        summary: 'Track order shipment via RajaOngkir V2 (owner or admin)',
        security: authRefs,
        responses: {
          '200': jsonResponse('Shipment tracking details', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              courier: { type: 'string' },
              trackingNumber: { type: 'string' },
              tracking: { type: 'object' },
            },
          }),
          '400': errorResponse('Invalid order ID or tracking number not set yet'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Forbidden (not the order owner or admin)'),
          '404': errorResponse('Order not found'),
        },
      },
    },
    '/orders/{orderId}': {
      parameters: [
        {
          name: 'orderId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      get: {
        tags: ['Orders'],
        summary: 'Get a single order (owner or admin)',
        description: 'Accessible only by the order owner or an admin.',
        security: authRefs,
        responses: {
          '200': jsonResponse('Order', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              order: { $ref: '#/components/schemas/Order' },
            },
          }),
          '400': errorResponse('Invalid order ID'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Forbidden (not the order owner or admin)'),
          '404': errorResponse('Order not found'),
          '500': errorResponse('Failed to retrieve order'),
        },
      },
      put: {
        tags: ['Orders'],
        summary: "Update an order's status (admin)",
        security: authRefs,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { $ref: '#/components/schemas/OrderStatus' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Status updated', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: {
                type: 'string',
                example: 'Order status updated successfully',
              },
              order: { $ref: '#/components/schemas/Order' },
            },
          }),
          '400': errorResponse('Invalid status'),
          '401': errorResponse('Unauthorized'),
          '403': errorResponse('Forbidden (admin role required)'),
          '404': errorResponse('Order not found'),
          '500': errorResponse('Failed to update order status'),
        },
      },
    },
    '/shipping/destinations': {
      get: {
        tags: ['Shipping'],
        summary: 'Search domestic shipping destinations (RajaOngkir V2)',
        security: noAuth,
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: true,
            schema: { type: 'string', minLength: 2 },
            description: 'City, district, or subdistrict keyword',
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 20, default: 10 },
          },
          {
            name: 'offset',
            in: 'query',
            schema: { type: 'integer', minimum: 0, default: 0 },
          },
        ],
        responses: {
          '200': jsonResponse('Matching destinations', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              destinations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'integer' },
                    label: { type: 'string' },
                    province_name: { type: 'string' },
                    city_name: { type: 'string' },
                    district_name: { type: 'string' },
                    subdistrict_name: { type: 'string' },
                    zip_code: { type: 'string' },
                  },
                },
              },
            },
          }),
          '400': errorResponse('Search query too short'),
          '502': errorResponse('Failed to fetch destinations from RajaOngkir'),
        },
      },
    },
    '/shipping/rates': {
      post: {
        tags: ['Shipping'],
        summary: 'Calculate domestic shipping rates (RajaOngkir V2)',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['destinationId'],
                properties: {
                  destinationId: { type: 'string', example: '17500' },
                  weight: { type: 'integer', example: 500 },
                  products: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['product', 'quantity'],
                      properties: {
                        product: { type: 'string' },
                        quantity: { type: 'integer' },
                      },
                    },
                  },
                  courier: { type: 'string', example: 'jne:jnt:sicepat' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Available shipping rates', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              originId: { type: 'string' },
              destinationId: { type: 'string' },
              weight: { type: 'integer' },
              rates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    code: { type: 'string' },
                    service: { type: 'string' },
                    description: { type: 'string' },
                    cost: { type: 'number' },
                    etd: { type: 'string' },
                  },
                },
              },
            },
          }),
          '400': errorResponse('Invalid request payload'),
          '502': errorResponse('Failed to calculate shipping rates from RajaOngkir'),
        },
      },
    },
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check endpoint',
        description:
          'Returns service status, database connectivity status, and process uptime. Used for monitoring and load balancers.',
        security: noAuth,
        responses: {
          '200': jsonResponse('Service healthy', {
            type: 'object',
            properties: {
              status: { type: 'string', example: 'healthy' },
              timestamp: { type: 'string', format: 'date-time' },
              database: {
                type: 'string',
                example: 'connected',
                description: 'disconnected | connected | connecting | disconnecting',
              },
              uptime: {
                type: 'number',
                description: 'Process uptime in seconds',
              },
            },
          }),
          '503': errorResponse('Service unhealthy (database disconnected)'),
        },
      },
    },
    '/webhooks/midtrans': {
      post: {
        tags: ['Orders'],
        summary: 'Midtrans payment notification webhook',
        description:
          'Receives JSON notifications from Midtrans. Verifies SHA-512 `signature_key` and idempotently updates order status, clears cart, and decrements stock on settlement/capture.',
        security: noAuth,
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { type: 'object' } },
          },
        },
        responses: {
          '200': jsonResponse('Webhook processed', {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
            },
          }),
          '400': errorResponse('Invalid order_id or amount mismatch'),
          '403': errorResponse('Invalid Midtrans signature'),
          '404': errorResponse('Order not found'),
        },
      },
    },
  },
};

export default swaggerSpec;
