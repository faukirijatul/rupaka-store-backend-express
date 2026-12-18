import type { RequestHandler } from "express";

import * as userSvc from "../services/user.services.js";

/* ========================= */
/*   Auth                     */
/* ========================= */

export const register: RequestHandler = async (req, res) => {
  try {
    const body = req.body as { name: string; email: string; password: string };
    const result = await userSvc.registerService(body);
    return res.status(201).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Register Failed", error: (error as Error).message });
  }
};

export const login: RequestHandler = async (req, res) => {
  try {
    const body = req.body as { email: string; password: string };
    const result = await userSvc.loginService(body, res);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Login Failed", error: (error as Error).message });
  }
};

/* ========================= */
/*   Profile                  */
/* ========================= */

export const getUserProfile: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const result = await userSvc.getUserProfileService(userId);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Get user profile Failed", error: (error as Error).message });
  }
};

export const updateUser: RequestHandler = async (req, res) => {
  try {
    const userId = req.user!._id;
    const body = req.body as { name?: string; email?: string; password?: string };
    const result = await userSvc.updateUserService(userId, body);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "status" in error) {
      return res.status((error as { status: number }).status).json({ success: false, message: (error as { message: string }).message });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Update user failed", error: (error as Error).message });
  }
};

export const logout: RequestHandler = (_req, res) => {
  try {
    const result = userSvc.logoutService(res);
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Logout Failed", error: (error as Error).message });
  }
};
