import jwt from 'jsonwebtoken';
import type { CookieOptions, Response } from 'express';
import type { HydratedDocument } from 'mongoose';

import type { IUser } from '@/types/index.js';

const isProduction = process.env.NODE_ENV === 'production';

const baseCookieOptions: CookieOptions = {
  httpOnly: isProduction,
  secure: isProduction,
  sameSite: isProduction ? 'none' : 'lax',
  path: '/',
};

export const createAccessToken = (user: HydratedDocument<IUser>, res: Response): void => {
  const tokenVersion = user.tokenVersion ?? 1;
  const token = jwt.sign({ id: user._id.toString(), tokenVersion }, process.env.JWT_SECRET as string, {
    expiresIn: '5m',
  });

  res.cookie('token', token, {
    ...baseCookieOptions,
    maxAge: 5 * 60 * 1000, // 5 minutes
    expires: new Date(Date.now() + 5 * 60 * 1000),
  });
};

export const createToken = (user: HydratedDocument<IUser>, res: Response): void => {
  const tokenVersion = user.tokenVersion ?? 1;
  createAccessToken(user, res);

  const refreshToken = jwt.sign(
    { id: user._id.toString(), tokenVersion },
    process.env.JWT_REFRESH_TOKEN_SECRET as string,
    { expiresIn: '30d' }
  );

  res.cookie('refreshToken', refreshToken, {
    ...baseCookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });
};

export const removeToken = (res: Response): void => {
  res.clearCookie('token', baseCookieOptions);
  res.clearCookie('refreshToken', baseCookieOptions);
};
