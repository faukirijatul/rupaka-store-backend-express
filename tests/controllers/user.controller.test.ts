import * as userController from '../../src/controllers/user.controller.js';
import { createMockRequest, createMockResponse, getLastJsonBody } from '../helpers/mockExpress.js';

jest.mock('../../src/services/user.services.js', () => ({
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

// eslint-disable-next-line import/first
import * as userSvc from '../../src/services/user.services.js';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('controllers/user.controller', () => {
  describe('register', () => {
    it('responds 400 when already registered', async () => {
      const req = createMockRequest({
        body: { name: 'Budi', email: 'banned@test.com', password: 'strongpassword123' },
      });
      const res = createMockResponse();
      await userController.register(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
    it('responds 400 for short password', async () => {
      const req = createMockRequest({ body: { name: 'Budi', email: 'a@b.com', password: 'short' } });
      const res = createMockResponse();
      await userController.register(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
    it('creates the user successfully', async () => {
      const req = createMockRequest({ body: { name: 'Budi', email: 'budi@test.com', password: 'strongpassword123' } });
      const res = createMockResponse();
      await userController.register(req, res);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(getLastJsonBody(res).user).not.toHaveProperty('password');
    });
  });

  describe('login', () => {
    it('responds 400 when user not found', async () => {
      (userSvc.loginService as jest.Mock).mockRejectedValueOnce({ status: 400, message: 'Invalid email or password' });
      const req = createMockRequest({ body: { email: 'noone@test.com', password: 'password' } });
      const res = createMockResponse();
      await userController.login(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
    it('sets auth cookies on success', async () => {
      const req = createMockRequest({ body: { email: 'budi@test.com', password: 'strongpassword123' } });
      const res = createMockResponse();
      await userController.login(req, res);
      expect(res.cookie).toHaveBeenCalled();
      expect(getLastJsonBody(res)).toMatchObject({ success: true, user: { name: 'Budi' } });
    });
  });

  describe('getUserProfile', () => {
    it('responds 400 when missing', async () => {
      (userSvc.getUserProfileService as jest.Mock).mockRejectedValueOnce({ status: 400, message: 'User not found' });
      const req = createMockRequest({ user: { _id: 'u1' } });
      const res = createMockResponse();
      await userController.getUserProfile(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
    it('returns profile without password', async () => {
      (userSvc.getUserProfileService as jest.Mock).mockResolvedValueOnce({
        success: true,
        user: { _id: 'u1', name: 'Budi' },
      });
      const req = createMockRequest({ user: { _id: 'u1' } });
      const res = createMockResponse();
      await userController.getUserProfile(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(getLastJsonBody(res).user.name).toBe('Budi');
    });
  });

  describe('updateUser', () => {
    it('responds 404 when not found', async () => {
      (userSvc.updateUserService as jest.Mock).mockRejectedValueOnce({ status: 404, message: 'User not found' });
      const req = createMockRequest({ user: { _id: 'u1' }, body: {} });
      const res = createMockResponse();
      await userController.updateUser(req, res);
      expect(res.status).toHaveBeenCalledWith(404);
    });
    it('responds 400 when no data provided', async () => {
      (userSvc.updateUserService as jest.Mock).mockRejectedValueOnce({
        status: 400,
        message: 'No update data provided',
      });
      const req = createMockRequest({ user: { _id: 'u1' }, body: {} });
      const res = createMockResponse();
      await userController.updateUser(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
    it('updates successfully', async () => {
      (userSvc.updateUserService as jest.Mock).mockResolvedValueOnce({
        success: true,
        user: { _id: 'u1', name: 'Updated' },
      });
      const req = createMockRequest({ user: { _id: 'u1' }, body: { name: 'Updated' } });
      const res = createMockResponse();
      await userController.updateUser(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('logout', () => {
    it('logs out successfully', async () => {
      const req = createMockRequest();
      const res = createMockResponse();
      await userController.logout(req, res);
      expect(userSvc.logoutService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
