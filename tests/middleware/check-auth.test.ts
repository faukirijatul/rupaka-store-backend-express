import jwt from 'jsonwebtoken';

import { checkAuth, optionalAuth } from '../../src/middleware/check-auth.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/models/user.model.js', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));

import User from '../../src/models/user.model.js';

const mockedFindById = User.findById as unknown as jest.Mock;

const USER_ID = '64b7f1a2c3d4e5f607182930';

const signAccessToken = (id = USER_ID, tokenVersion?: number) =>
  jwt.sign({ id, ...(tokenVersion !== undefined ? { tokenVersion } : {}) }, process.env.JWT_SECRET as string, {
    expiresIn: '5m',
  });

const signRefreshToken = (id = USER_ID, tokenVersion?: number) =>
  jwt.sign(
    { id, ...(tokenVersion !== undefined ? { tokenVersion } : {}) },
    process.env.JWT_REFRESH_TOKEN_SECRET as string,
    {
      expiresIn: '30d',
    }
  );

describe('middleware/checkAuth', () => {
  it('responds 401 when no auth cookies are present', async () => {
    const req = createMockRequest();
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(getLastJsonBody(res)).toEqual({
      success: false,
      message: 'Unauthorized',
    });
  });

  it('attaches the user and calls next for a valid access token', async () => {
    const user = { _id: USER_ID, role: 'admin' };
    mockedFindById.mockResolvedValue(user);

    const req = createMockRequest({ cookies: { token: signAccessToken() } });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(mockedFindById).toHaveBeenCalledWith(USER_ID);
    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("responds 403 when the access token tokenVersion does not match the user's current tokenVersion", async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 2 };
    mockedFindById.mockResolvedValue(user);

    const req = createMockRequest({
      cookies: { token: signAccessToken(USER_ID, 1) },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(getLastJsonBody(res)).toMatchObject({
      success: false,
    });
  });

  it('responds 403 when the access token is invalid', async () => {
    const req = createMockRequest({ cookies: { token: 'not-a-jwt' } });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(getLastJsonBody(res)).toMatchObject({
      success: false,
      message: 'Invalid token',
    });
  });

  it('responds 401 when the token is valid but the user no longer exists', async () => {
    mockedFindById.mockResolvedValue(null);

    const req = createMockRequest({ cookies: { token: signAccessToken() } });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('refreshes the access token when only a refresh token is provided', async () => {
    const user = { _id: USER_ID, role: 'user', save: jest.fn().mockResolvedValue(undefined) };
    mockedFindById.mockResolvedValue(user);

    const req = createMockRequest({
      cookies: { refreshToken: signRefreshToken() },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.cookie).toHaveBeenCalledWith('token', expect.any(String), expect.any(Object));
  });

  it('responds 403 when the refresh token is invalid', async () => {
    const req = createMockRequest({ cookies: { refreshToken: 'invalid' } });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("responds 403 when the refresh token tokenVersion does not match the user's current tokenVersion", async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 2 };
    mockedFindById.mockResolvedValue(user);

    const req = createMockRequest({
      cookies: { refreshToken: signRefreshToken(USER_ID, 1) },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(getLastJsonBody(res)).toMatchObject({
      success: false,
    });
  });

  it('prefers the access token when both cookies are sent', async () => {
    mockedFindById.mockResolvedValue({ _id: USER_ID, role: 'user' });

    const req = createMockRequest({
      cookies: { token: signAccessToken(), refreshToken: signRefreshToken() },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    // Access-token flow must not mint new cookies.
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('refreshes only the access token when access token is expired without rotating tokenVersion', async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 1, save: jest.fn().mockResolvedValue(undefined) };
    mockedFindById.mockResolvedValue(user);

    const expiredToken = jwt.sign({ id: USER_ID, tokenVersion: 1 }, process.env.JWT_SECRET as string, {
      expiresIn: '0s',
    });

    const req = createMockRequest({
      cookies: { token: expiredToken, refreshToken: signRefreshToken(USER_ID, 1) },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await checkAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual(user);
    expect(res.cookie).toHaveBeenCalledTimes(1);
    expect(res.cookie).toHaveBeenCalledWith('token', expect.any(String), expect.any(Object));
    expect(user.tokenVersion).toBe(1);
    expect(user.save).not.toHaveBeenCalled();
  });

  it('allows concurrent requests with the same expired access token and refresh token to succeed', async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 1, save: jest.fn().mockResolvedValue(undefined) };
    mockedFindById.mockResolvedValue(user);

    const expiredToken = jwt.sign({ id: USER_ID, tokenVersion: 1 }, process.env.JWT_SECRET as string, {
      expiresIn: '0s',
    });
    const refreshToken = signRefreshToken(USER_ID, 1);

    const req1 = createMockRequest({ cookies: { token: expiredToken, refreshToken } });
    const req2 = createMockRequest({ cookies: { token: expiredToken, refreshToken } });
    const res1 = createMockResponse();
    const res2 = createMockResponse();
    const next1 = jest.fn();
    const next2 = jest.fn();

    await Promise.all([checkAuth(req1, res1, next1), checkAuth(req2, res2, next2)]);

    expect(next1).toHaveBeenCalledTimes(1);
    expect(next2).toHaveBeenCalledTimes(1);
    expect(user.tokenVersion).toBe(1);
    expect(user.save).not.toHaveBeenCalled();
  });
});

describe('middleware/optionalAuth', () => {
  it('calls next without error when no auth cookies are present', async () => {
    const req = createMockRequest();
    const res = createMockResponse();
    const next = jest.fn();

    await optionalAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toBeUndefined();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('calls next without error when access token is invalid', async () => {
    const req = createMockRequest({ cookies: { token: 'invalid-jwt' } });
    const res = createMockResponse();
    const next = jest.fn();

    await optionalAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toBeUndefined();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('attaches user when access token is valid', async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 1 };
    const select = jest.fn().mockResolvedValue(user);
    mockedFindById.mockReturnValue({ select });

    const req = createMockRequest({ cookies: { token: signAccessToken(USER_ID, 1) } });
    const res = createMockResponse();
    const next = jest.fn();

    await optionalAuth(req, res, next);

    expect(select).toHaveBeenCalledWith('-password');
    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('refreshes access token and attaches user when access token expired and refresh token is valid', async () => {
    const user = { _id: USER_ID, role: 'user', tokenVersion: 1 };
    const select = jest.fn().mockResolvedValue(user);
    mockedFindById.mockReturnValue({ select });

    const expiredToken = jwt.sign({ id: USER_ID, tokenVersion: 1 }, process.env.JWT_SECRET as string, {
      expiresIn: '0s',
    });

    const req = createMockRequest({
      cookies: { token: expiredToken, refreshToken: signRefreshToken(USER_ID, 1) },
    });
    const res = createMockResponse();
    const next = jest.fn();

    await optionalAuth(req, res, next);

    expect(res.cookie).toHaveBeenCalledWith('token', expect.any(String), expect.any(Object));
    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
