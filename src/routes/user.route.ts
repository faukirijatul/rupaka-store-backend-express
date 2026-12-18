import express from "express";

import * as userController from "../controllers/user.controller.js";
import { checkAuth } from "../middleware/check-auth.js";
import { authLimiter } from "../middleware/rate-limit.js";

const router = express.Router();

router.post("/auth/register", authLimiter, userController.register);
router.post("/auth/login", authLimiter, userController.login);
router.post("/auth/logout", checkAuth, userController.logout);
router.get("/users/me", checkAuth, userController.getUserProfile);
router.put("/users/profile", checkAuth, userController.updateUser);

export default router;
