import crypto from 'crypto';
import { resetPasswordService } from '../../src/services/user.services.js';
import User from '../../src/models/user.model.js';

jest.mock('../../src/models/user.model.js', () => ({
  __esModule: true,
  default: { findOne: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('services/user.services - resetPasswordService', () => {
  it('throws 400 when token is missing', async () => {
    await expect(resetPasswordService('', 'newpassword123')).rejects.toMatchObject({ status: 400 });
  });

  it('throws 400 when password is too short', async () => {
    await expect(resetPasswordService('token-abc', 'short')).rejects.toMatchObject({ status: 400 });
  });

  it('throws 400 when the token is invalid or expired', async () => {
    (User.findOne as jest.Mock).mockResolvedValueOnce(null);
    await expect(resetPasswordService('expired-token', 'newpassword123')).rejects.toMatchObject({
      status: 400,
      message: 'Invalid or expired reset token',
    });
  });

  it('updates the password, clears the reset token, and bumps tokenVersion', async () => {
    const hashedToken = crypto.createHash('sha256').update('token-abc').digest('hex');
    const user = {
      name: 'Budi',
      password: 'oldpassword123',
      resetPasswordToken: hashedToken,
      resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000),
      tokenVersion: 1,
      save: jest.fn().mockResolvedValue(undefined),
    };
    (User.findOne as jest.Mock).mockResolvedValueOnce(user);

    const result = await resetPasswordService('token-abc', 'newpassword123');

    expect(result).toMatchObject({ success: true, message: 'Password reset successful' });
    expect(user.password).not.toBe('oldpassword123');
    expect(user.password).not.toBe('newpassword123');
    expect(user.resetPasswordToken).toBeUndefined();
    expect(user.resetPasswordExpires).toBeUndefined();
    expect(user.tokenVersion).toBe(2);
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(User.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        resetPasswordToken: hashedToken,
        resetPasswordExpires: { $gt: expect.any(Date) },
      })
    );
  });
});
