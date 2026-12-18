import * as orderController from "../../src/controllers/order.controller.js";
import {
  createMockRequest,
  createMockResponse,
  getLastJsonBody,
} from "../helpers/mockExpress.js";

jest.mock("stripe", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    checkout: { sessions: { create: jest.fn(), retrieve: jest.fn() } },
    webhooks: {
      constructEvent: jest.fn(),
    },
  })),
}));

jest.mock("../../src/models/order.model.js", () => ({
  __esModule: true,
  default: Object.assign(
    jest.fn(),
    {
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    },
    {
      __esModule: true,
    }
  ),
}));

jest.mock("../../src/models/cart.model.js", () => ({
  __esModule: true,
  default: { findOneAndUpdate: jest.fn() },
}));

jest.mock("../../src/models/product.model.js", () => ({
  __esModule: true,
  default: { findByIdAndUpdate: jest.fn() },
}));

// eslint-disable-next-line import/first
import Stripe from "stripe";
// eslint-disable-next-line import/first
import Order from "../../src/models/order.model.js";
// eslint-disable-next-line import/first
import Cart from "../../src/models/cart.model.js";
// eslint-disable-next-line import/first
import Product from "../../src/models/product.model.js";

const stripeInstance = (Stripe as unknown as jest.Mock).mock.results[0].value as {
  webhooks: { constructEvent: jest.Mock };
};
const mockedWebhookConstructEvent =
  stripeInstance.webhooks.constructEvent as unknown as jest.Mock;

const mockedOrderFindById = Order.findById as unknown as jest.Mock;
const mockedOrderFindByIdAndUpdate =
  Order.findByIdAndUpdate as unknown as jest.Mock;
const mockedCartFindOneAndUpdate =
  Cart.findOneAndUpdate as unknown as jest.Mock;
const mockedProductFindByIdAndUpdate =
  Product.findByIdAndUpdate as unknown as jest.Mock;

const USER_ID = "64b7f1a2c3d4e5f607182930";
const ORDER_ID = "64b7f1a2c3d4e5f607182932";

beforeEach(() => {
  mockedWebhookConstructEvent.mockReset();
  mockedOrderFindById.mockReset();
  mockedOrderFindByIdAndUpdate.mockReset();
  mockedCartFindOneAndUpdate.mockReset();
  mockedProductFindByIdAndUpdate.mockReset();
});

describe("stripeWebhook", () => {
  const webhookEvent = (orderId: string, paid = false) => ({
    type: "checkout.session.completed",
    data: {
      object: {
        metadata: { orderId },
      },
    },
  });

  const baseOrder = (status: string, payment: boolean) => ({
    _id: ORDER_ID,
    payment: payment,
    status: status,
    user: USER_ID,
    products: [{ product: "product-1", quantity: 2 }],
  });

  it("responds 400 when Stripe-Signature header is missing", async () => {
    const req = createMockRequest({ headers: {} });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.send).toHaveBeenCalledWith("Missing Stripe-Signature header");
  });

  it("responds 400 when signature verification fails", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(mockedWebhookConstructEvent).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.send).toHaveBeenCalledWith("Webhook Error: Invalid signature");
  });

  it("responds 200 received for non-checkout events", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => ({
      type: "payment_intent.created",
      data: { object: {} },
    }));

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(mockedOrderFindById).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(getLastJsonBody(res)).toMatchObject({ received: true });
  });

  it("responds 404 when order not found", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => webhookEvent("order-missing"));
    mockedOrderFindById.mockReturnValue(null);

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(mockedOrderFindById).toHaveBeenCalledWith("order-missing");
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.send).toHaveBeenCalledWith("Order not found");
  });

  it("responds 200 and processes order when not yet paid", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => webhookEvent(ORDER_ID));
    mockedOrderFindById.mockReturnValue(baseOrder("Unpaid", false));
    mockedOrderFindByIdAndUpdate.mockReturnValue({
      _id: ORDER_ID,
      payment: true,
      status: "Placed",
    });
    mockedCartFindOneAndUpdate.mockReturnValue({ products: [] });
    mockedProductFindByIdAndUpdate.mockReturnValue(null);

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(mockedOrderFindByIdAndUpdate).toHaveBeenCalledWith(
      ORDER_ID,
      { status: "Placed", payment: true },
      { new: true }
    );
    expect(mockedCartFindOneAndUpdate).toHaveBeenCalledWith(
      { user: USER_ID },
      { $set: { products: [] } },
      { new: true }
    );
    expect(mockedProductFindByIdAndUpdate).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(getLastJsonBody(res)).toMatchObject({
      success: true,
      message: "Payment verified via webhook",
    });
  });

  it("responds 200 and skips when order already paid/placed (idempotency)", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => webhookEvent(ORDER_ID));
    mockedOrderFindById.mockReturnValue(baseOrder("Placed", true));

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(mockedOrderFindByIdAndUpdate).not.toHaveBeenCalled();
    expect(mockedCartFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockedProductFindByIdAndUpdate).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(getLastJsonBody(res)).toMatchObject({
      success: true,
      message: "Payment already verified via webhook",
    });
  });

  it("responds 500 when database query fails", async () => {
    mockedWebhookConstructEvent.mockImplementation(() => webhookEvent(ORDER_ID));
    mockedOrderFindById.mockRejectedValue(new Error("db down"));

    const req = createMockRequest({
      headers: { "Stripe-Signature": "whsec_dummy" },
    });
    const res = createMockResponse();

    await orderController.stripeWebhook(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(getLastJsonBody(res)).toMatchObject({
      success: false,
      message: "Stripe Verify Failed",
    });
  });
});
