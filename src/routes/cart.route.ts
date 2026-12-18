import express from "express";

import * as cartController from "../controllers/cart.controller.js";
import { checkAuth } from "../middleware/check-auth.js";

const router = express.Router();

router.post("/", checkAuth, cartController.createCartItem);

router.get("/", checkAuth, cartController.getCart);

router.put("/", checkAuth, cartController.updateCartItem);

router.delete(
  "/products/:productId/:size",
  checkAuth,
  cartController.removeFromCart,
);

export default router;
