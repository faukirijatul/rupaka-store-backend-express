import * as userController from '../../src/controllers/user.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/user.service.js', () => ({
  __esModule: true,
  registerService: jest.fn().mockImplementation(async (body: any) => {
    if (body.email === 'banned@test.com') throw { status: 400, message: 'User already exists' };
    if (!body.password || body.password.length < 8)
      throw { status: 400, message: 'Password must be at least 8 characters' };
    return { success: true, user: { _id: 'u1', name: body.name, email: body.email }, message: 'Register successful' };
  }),
  loginService: jest.fn().mockImplementation(async (body: any, res?: any) => {
    if (!body.password || !body.email) throw { status: 400, message: 'Invalid email or password' };
    if (res) res.cookie('token', 'jwt-token-here', { httpOnly: true });
    return { success: true, user: { _id: 'u1', name: 'Budi', email: body.email }, message: 'Login successful' };
  }),
  getUserProfileService: jest.fn(),
  updateUserService: jest.fn(),
  logoutService: jest.fn().mockReturnValue({ success: true, message: 'Logout successful' }),
}));

import * as userSvc from '../../src/services/user.service.js';

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/user.controller', () => {
  describe('register', () => {
    it('forwards 400 error to next when already registered', async () => {
      const req = createMockRequest({
        body: { name: 'Budi', email: 'banned@test.com', password: 'strongpassword123' },
      });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.register(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'User already exists' });
    });

    it('forwards 400 error to next for short password', async () => {
      const req = createMockRequest({ body: { name: 'Budi', email: 'a@b.com', password: 'short' } });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.register(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith({ status: 400, message: 'Password must be at least 8 characters' });
    });

    it('creates the user successfully', async () => {
      const req = createMockRequest({ body: { name: 'Budi', email: 'budi@test.com', password: 'strongpassword123' } });
      const res = createMockResponse();

      await userController.register(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(201);
      expect(getLastJsonBody(res).user).not.toHaveProperty('password');
    });
  });

  describe('login', () => {
    it('forwards 400 error to next when user not found', async () => {
      const err = { status: 400, message: 'Invalid email or password' };
      (userSvc.loginService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ body: { email: 'noone@test.com', password: 'password' } });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.login(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('sets auth cookies on success', async () => {
      const req = createMockRequest({ body: { email: 'budi@test.com', password: 'strongpassword123' } });
      const res = createMockResponse();

      await userController.login(req, res, jest.fn());
      await flushAsync();

      expect(res.cookie).toHaveBeenCalled();
      expect(getLastJsonBody(res)).toMatchObject({ success: true, user: { name: 'Budi' } });
    });
  });

  describe('getSession', () => {
    it('returns authenticated false and null user when unauthenticated', async () => {
      const req = createMockRequest();
      const res = createMockResponse();

      await userController.getSession(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toEqual({
        success: true,
        authenticated: false,
        user: null,
      });
    });

    it('returns authenticated true and user without password when authenticated', async () => {
      const req = createMockRequest({ user: { _id: 'u1', name: 'Budi', password: 'secret' } });
      const res = createMockResponse();

      await userController.getSession(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toEqual({
        success: true,
        authenticated: true,
        user: { _id: 'u1', name: 'Budi' },
      });
    });
  });

  describe('getUserProfile', () => {
    it('forwards 400 error to next when missing', async () => {
      const err = { status: 400, message: 'User not found' };
      (userSvc.getUserProfileService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ user: { _id: 'u1' } });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.getUserProfile(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('returns profile without password', async () => {
      (userSvc.getUserProfileService as jest.Mock).mockResolvedValueOnce({
        success: true,
        user: { _id: 'u1', name: 'Budi' },
      });
      const req = createMockRequest({ user: { _id: 'u1' } });
      const res = createMockResponse();

      await userController.getUserProfile(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res)).toMatchObject({ user: { name: 'Budi' } });
    });
  });

  describe('updateUser', () => {
    it('forwards 404 error to next when not found', async () => {
      const err = { status: 404, message: 'User not found' };
      (userSvc.updateUserService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ user: { _id: 'u1' }, body: {} });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.updateUser(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('forwards 400 error to next when no data provided', async () => {
      const err = { status: 400, message: 'No update data provided' };
      (userSvc.updateUserService as jest.Mock).mockRejectedValueOnce(err);
      const req = createMockRequest({ user: { _id: 'u1' }, body: {} });
      const res = createMockResponse();
      const next = jest.fn();

      await userController.updateUser(req, res, next);
      await flushAsync();

      expect(next).toHaveBeenCalledWith(err);
    });

    it('updates successfully', async () => {
      (userSvc.updateUserService as jest.Mock).mockResolvedValueOnce({
        success: true,
        user: { _id: 'u1', name: 'Updated' },
      });
      const req = createMockRequest({ user: { _id: 'u1' }, body: { name: 'Updated' } });
      const res = createMockResponse();

      await userController.updateUser(req, res, jest.fn());
      await flushAsync();

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('logout', () => {
    it('logs out successfully', async () => {
      const req = createMockRequest();
      const res = createMockResponse();

      await userController.logout(req, res, jest.fn());
      await flushAsync();

      expect(userSvc.logoutService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
