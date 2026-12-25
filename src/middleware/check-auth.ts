import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';

import User from '../models/user.model.js';
import { createAccessToken } from '../utils/jwt.js';

const isExpiredError = (error: unknown): boolean => {
  return error instanceof Error && error.name === 'TokenExpiredError';
};

export const checkAuth: RequestHandler = async (req, res, next) => {
  try {
    const token = req.cookies?.token as string | undefined;
    const refreshToken = req.cookies?.refreshToken as string | undefined;

    if (!token && !refreshToken) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Try the access token first.
    if (token) {
      try {
        const decodedToken = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;

        const user = await User.findById(decodedToken.id);
        if (!user) {
          return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        if ((decodedToken.tokenVersion ?? 1) !== (user.tokenVersion ?? 1)) {
          return res.status(403).json({
            success: false,
            message: 'Token version mismatch, token is no longer valid. Please login again.',
          });
        }

        req.user = user;
        next();
        return;
      } catch (error) {
        // An expired access token falls back to the refresh token before giving up.
        if (!isExpiredError(error)) {
          return res.status(403).json({
            success: false,
            message: 'Invalid token',
            error: (error as Error).message,
          });
        }
      }
    }

    // Fall back to the refresh token (covers expired access tokens and
    // requests that only have the refresh token). Do not rotate tokenVersion
    // here so concurrent requests carrying the same refreshToken do not race.
    if (refreshToken) {
      try {
        const decodedToken = jwt.verify(refreshToken, process.env.JWT_REFRESH_TOKEN_SECRET as string) as jwt.JwtPayload;

        const user = await User.findById(decodedToken.id);
        if (!user) {
          return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        if ((decodedToken.tokenVersion ?? 1) !== (user.tokenVersion ?? 1)) {
          return res.status(403).json({
            success: false,
            message: 'Token version mismatch, token is no longer valid. Please login again.',
          });
        }

        createAccessToken(user, res);

        req.user = user;
        next();
        return;
      } catch (error) {
        return res.status(403).json({
          success: false,
          message: 'Invalid token',
          error: (error as Error).message,
        });
      }
    }

    return res.status(401).json({ success: false, message: 'Unauthorized' });
  } catch (error) {
    console.log(error);
    return res.status(401).json({
      success: false,
      message: 'Server Error',
      error: (error as Error).message,
    });
  }
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.token as string | undefined;
    const refreshToken = req.cookies?.refreshToken as string | undefined;

    if (!token && !refreshToken) {
      next();
      return;
    }

    if (token) {
      try {
        const decodedToken = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;
        const user = await User.findById(decodedToken.id).select('-password');
        if (user && (decodedToken.tokenVersion ?? 1) === (user.tokenVersion ?? 1)) {
          req.user = user;
          next();
          return;
        }
        if (user) {
          next();
          return;
        }
      } catch (error) {
        if (!isExpiredError(error)) {
          next();
          return;
        }
      }
    }

    if (refreshToken) {
      try {
        const decodedToken = jwt.verify(refreshToken, process.env.JWT_REFRESH_TOKEN_SECRET as string) as jwt.JwtPayload;
        const user = await User.findById(decodedToken.id).select('-password');
        if (user && (decodedToken.tokenVersion ?? 1) === (user.tokenVersion ?? 1)) {
          createAccessToken(user, _res);
          req.user = user;
        }
      } catch {
        // Unauthenticated session check should not fail with 401/403.
      }
    }

    next();
  } catch {
    next();
  }
};
