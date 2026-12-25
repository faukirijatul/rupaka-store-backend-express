import bcrypt from 'bcrypt';
import validator from 'validator';
import crypto from 'crypto';

import User from '../models/user.model.js';
import type { IUser } from '../types/index.js';
import { createToken, removeToken } from '../utils/jwt.js';
import { sendEmailQuiet, sendEmail } from '../utils/email.js';
import { welcomeEmailTemplate, welcomeEmailText } from '../utils/email-templates.js';
import { resetPasswordEmailTemplate } from '../utils/email-templates.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}
export interface LoginInput {
  email: string;
  password: string;
}
export interface UpdateUserInput {
  name?: string;
  email?: string;
  password?: string;
}

const MIN_PASSWORD_LENGTH = 8;
const GENERIC_FORGOT_PASSWORD_MESSAGE = 'If an account exists with that email, a reset link has been sent';

const hashPassword = async (password: string) => bcrypt.hash(password, 10);
const hashResetToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const stripPassword = <T>(user: T): Omit<T, 'password'> => {
  const { password: _pw, ...rest } = user as any;
  return rest as any;
};

export const registerService = async (body: RegisterInput) => {
  const { name, email, password } = body;

  if (await User.findOne({ email })) throw { status: 400, message: 'User already exists' };
  if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };
  if (!validator.isLength(name, { min: 2 })) throw { status: 400, message: 'Name must be at least 2 characters' };
  if (!validator.isLength(password, { min: MIN_PASSWORD_LENGTH }))
    throw { status: 400, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };

  const newUser = (await User.create({ name, email, password: await hashPassword(password) })).toObject();
  await sendEmailQuiet({
    to: email,
    subject: 'Welcome to Rupaka',
    text: welcomeEmailText({ name }),
    html: welcomeEmailTemplate({ name }),
  });
  return {
    success: true,
    user: stripPassword(newUser),
    message: 'Register successful',
  };
};

export const loginService = async (body: LoginInput, res: any) => {
  const { email, password } = body;

  const user = await User.findOne({ email });
  if (!user) throw { status: 400, message: 'Invalid email or password' };
  if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) throw { status: 400, message: 'Invalid email or password' };

  createToken(user, res);

  return {
    success: true,
    user: stripPassword(user.toObject()),
    message: 'Login successful',
  };
};

export const forgotPasswordService = async (email: string): Promise<{ success: boolean; message?: string }> => {
  if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };

  const user = await User.findOne({ email });
  if (!user) return { success: true, message: GENERIC_FORGOT_PASSWORD_MESSAGE };

  const token = crypto.randomBytes(32).toString('hex');
  user.resetPasswordToken = hashResetToken(token);
  user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();

  const clientUrl = process.env.CLIENT_URL?.split(',')[0]?.trim();
  const resetUrl = `${clientUrl}/reset-password?token=${token}`;

  await sendEmail({
    to: email,
    subject: 'Reset password for your Rupaka account',
    text: `Reset your password: ${resetUrl}`,
    html: resetPasswordEmailTemplate({ name: user.name, resetUrl }),
  });

  return { success: true, message: GENERIC_FORGOT_PASSWORD_MESSAGE };
};

export const getUserProfileService = async (userId: string) => {
  const user = await User.findById(userId).select('-password');
  if (!user) throw { status: 400, message: 'User not found' };
  return {
    success: true,
    user: user.toObject(),
    message: 'Get user profile successful',
  };
};

export const updateUserService = async (userId: string, body: UpdateUserInput) => {
  const { name, email, password } = body;
  const user = await User.findById(userId);
  if (!user) throw { status: 404, message: 'User not found' };

  const updateData: Partial<Pick<IUser, 'name' | 'email' | 'password'>> = {};

  if (name) {
    if (!validator.isLength(name, { min: 2 })) throw { status: 400, message: 'Name must be at least 2 characters' };
    updateData.name = name;
  }

  if (email) {
    if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };
    const emailExists = await User.findOne({ email, _id: { $ne: userId } });
    if (emailExists) throw { status: 400, message: 'Email already in use' };
    updateData.email = email;
  }

  if (password) {
    if (!validator.isLength(password, { min: MIN_PASSWORD_LENGTH }))
      throw { status: 400, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
    updateData.password = await hashPassword(password);
  }

  if (Object.keys(updateData).length === 0) throw { status: 400, message: 'No update data provided' };

  const updatedUser = await User.findByIdAndUpdate(userId, updateData, {
    new: true,
    runValidators: true,
  }).select('-password');
  return {
    success: true,
    user: updatedUser,
    message: 'User updated successfully',
  };
};

export const logoutService = (res: any) => {
  removeToken(res);
  return { success: true, message: 'Logout successful' };
};

export const resetPasswordService = async (token: string, password: string) => {
  if (!token) throw { status: 400, message: 'Reset token is required' };
  if (!validator.isLength(password, { min: MIN_PASSWORD_LENGTH }))
    throw { status: 400, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };

  const user = await User.findOne({
    resetPasswordToken: hashResetToken(token),
    resetPasswordExpires: { $gt: new Date() },
  });
  if (!user) throw { status: 400, message: 'Invalid or expired reset token' };

  user.password = await hashPassword(password);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion ?? 1) + 1;
  await user.save();

  return { success: true, message: 'Password reset successful' };
};
