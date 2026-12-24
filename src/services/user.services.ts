import bcrypt from 'bcrypt';
import validator from 'validator';

import User from '../models/user.model.js';
import type { IUser } from '../types/index.js';
import { createToken, removeToken } from '../utils/jwt.js';
import { sendEmailQuiet } from '../utils/email.js';
import { welcomeEmailTemplate, welcomeEmailText } from '../utils/email-templates.js';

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

const hashPassword = async (password: string) => bcrypt.hash(password, 10);

const stripPassword = <T>(user: T): Omit<T, 'password'> => {
  const { password: _pw, ...rest } = user as any;
  return rest as any;
};

export const registerService = async (body: RegisterInput) => {
  const { name, email, password } = body;

  if (await User.findOne({ email })) throw { status: 400, message: 'User already exists' };
  if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };
  if (!validator.isLength(password, { min: 8 }))
    throw { status: 400, message: 'Password must be at least 8 characters' };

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
    if (!validator.isLength(name, { min: 1 })) throw { status: 400, message: 'Name cannot be empty' };
    updateData.name = name;
  }

  if (email) {
    if (!validator.isEmail(email)) throw { status: 400, message: 'Invalid email address' };
    const emailExists = await User.findOne({ email, _id: { $ne: userId } });
    if (emailExists) throw { status: 400, message: 'Email already in use' };
    updateData.email = email;
  }

  if (password) {
    if (!validator.isLength(password, { min: 8 }))
      throw { status: 400, message: 'Password must be at least 8 characters' };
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
