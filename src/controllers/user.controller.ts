import type { RequestHandler } from 'express';

import * as userSvc from '../services/user.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const register: RequestHandler = asyncHandler(async (req, res) => {
  const body = req.body as { name: string; email: string; password: string };
  const result = await userSvc.registerService(body);
  return res.status(201).json(result);
});

export const login: RequestHandler = asyncHandler(async (req, res) => {
  const body = req.body as { email: string; password: string };
  const result = await userSvc.loginService(body, res);
  return res.status(200).json(result);
});

export const getSession: RequestHandler = asyncHandler((req, res) => {
  if (!req.user) {
    return res.status(200).json({
      success: true,
      authenticated: false,
      user: null,
    });
  }

  const rawUser =
    typeof (req.user as { toObject?: () => unknown }).toObject === 'function'
      ? (req.user as { toObject: () => Record<string, unknown> }).toObject()
      : { ...(req.user as unknown as Record<string, unknown>) };
  const { password: _pw, ...safeUser } = rawUser;

  return res.status(200).json({
    success: true,
    authenticated: true,
    user: safeUser,
  });
});

export const getUserProfile: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const result = await userSvc.getUserProfileService(userId);
  return res.status(200).json(result);
});

export const updateUser: RequestHandler = asyncHandler(async (req, res) => {
  const userId = req.user!._id.toString();
  const body = req.body as {
    name?: string;
    email?: string;
    password?: string;
  };
  const result = await userSvc.updateUserService(userId, body);
  return res.status(200).json(result);
});

export const resetPassword: RequestHandler = asyncHandler(async (req, res) => {
  const body = req.body as { token: string; password: string };
  const result = await userSvc.resetPasswordService(body.token, body.password);
  return res.status(200).json(result);
});

export const logout: RequestHandler = asyncHandler((_req, res) => {
  const result = userSvc.logoutService(res);
  return res.status(200).json(result);
});

export const forgotPassword: RequestHandler = asyncHandler(async (req, res) => {
  const body = req.body as { email: string };
  const result = await userSvc.forgotPasswordService(body.email);
  return res.status(200).json(result);
});
