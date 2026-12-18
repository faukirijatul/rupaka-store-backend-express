import express from "express";

import * as cartController from "../controllers/cart.controller.js";
import { checkAuth } from "../middleware/check-auth.js";

const router = express.Router();

// POST /api/v1/cart — add item (action: "add") or bulk add (action: "bulk-add")
router.post("/", checkAuth, cartController.createCartItem);
// GET /api/v1/cart — get the current user's cart
router.get("/", checkAuth, cartController.getCart);
// PUT /api/v1/cart — update a line item (action: "update")
router.put("/", checkAuth, cartController.updateCartItem);
// DELETE /api/v1/cart/products/:productId/:size — remove a line item
router.delete(
  "/products/:productId/:size",
  checkAuth,
  cartController.removeFromCart
);

export default router;
