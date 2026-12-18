import express from "express";

import * as orderController from "../controllers/order.controller.js";
import { checkAuth } from "../middleware/check-auth.js";

const router = express.Router();

router.post("/orders", checkAuth, orderController.createOrder);
router.get("/orders", checkAuth, orderController.getUserOrders);
router.get("/orders/all", checkAuth, orderController.getAllOrders);
router.post("/orders/verify-stripe", checkAuth, orderController.stripeVerify);
// Stripe webhook (no auth required - uses signature verification)
router.post(
  "/webhook",
  express.raw({ type: "*/*" }),
  orderController.stripeWebhook
);
router.get("/orders/:orderId", checkAuth, orderController.getOrderById);
router.put("/orders/:orderId", checkAuth, orderController.updateOrderStatus);

export default router;
