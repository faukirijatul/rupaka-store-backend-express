import { forgotPasswordService } from '../../src/services/user.services.js';
import User from '../../src/models/user.model.js';
import * as emailSvc from '../../src/utils/email.js';

jest.mock('../../src/models/user.model.js', () => ({
  __esModule: true,
  default: { findOne: jest.fn() },
}));

jest.mock('../../src/utils/email.js', () => ({
  __esModule: true,
  sendEmail: jest.fn(),
  sendEmailQuiet: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('services/user.services - forgotPasswordService', () => {
  it('throws 400 for invalid email', async () => {
    await expect(forgotPasswordService('not-an-email')).rejects.toMatchObject({ status: 400 });
  });

  it('returns success without throwing when user is not found (no enumeration)', async () => {
    (User.findOne as jest.Mock).mockResolvedValueOnce(null);
    const result = await forgotPasswordService('unknown@test.com');
    expect(result).toMatchObject({ success: true });
    expect(emailSvc.sendEmail).not.toHaveBeenCalled();
  });

  it('stores a reset token, saves the user and sends a reset email', async () => {
    const user = {
      name: 'Budi',
      email: 'budi@test.com',
      resetPasswordToken: null as string | null,
      resetPasswordExpires: null as Date | null,
      save: jest.fn().mockResolvedValue(undefined),
    };
    (User.findOne as jest.Mock).mockResolvedValueOnce(user);
    (emailSvc.sendEmail as jest.Mock).mockResolvedValueOnce({ success: true, id: 'email-1' });

    const result = await forgotPasswordService('budi@test.com');

    expect(result).toMatchObject({
      success: true,
      message: 'If an account exists with that email, a reset link has been sent',
    });
    expect(user.resetPasswordToken).toEqual(expect.any(String));
    expect(user.resetPasswordExpires).toBeInstanceOf(Date);
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(emailSvc.sendEmail).toHaveBeenCalledTimes(1);
    const callArg = (emailSvc.sendEmail as jest.Mock).mock.calls[0][0];
    expect(callArg.to).toBe('budi@test.com');
    expect(callArg.subject).toMatch(/reset password/i);
    const match = /reset-password\?token=([a-f0-9]+)/.exec(callArg.html);
    expect(match).not.toBeNull();
    // Stored token in DB must be hashed, not the raw token sent in email
    expect(user.resetPasswordToken).not.toBe(match![1]);
    expect(user.resetPasswordToken).toHaveLength(64);
  });
});
