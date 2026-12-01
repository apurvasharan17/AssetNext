import bcrypt from 'bcryptjs';
import { User } from '../models';
import { signToken } from '../lib/auth';
import { HttpError } from '../lib/http';
import { log } from '../lib/activity';

export async function login(input: { email?: string; password?: string }) {
  const { email, password } = input;
  if (!email || !password) throw new HttpError(400, 'Email and password are required');
  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, 'Incorrect email or password');
  }
  if (user.status !== 'Active') throw new HttpError(403, 'This account has been deactivated. Contact your admin.');
  return { token: signToken(user), user };
}

export async function signup(input: { name?: string; email?: string; password?: string }) {
  const { name, email, password } = input;
  if (!name?.trim() || !email?.trim() || !password) throw new HttpError(400, 'Name, email and password are required');
  if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (exists) throw new HttpError(409, 'An account with this email already exists');
  // Signup always creates an Employee — no role selection, no self-elevation.
  const user = await User.create({
    name: name.trim(),
    email: email.trim(),
    password: await bcrypt.hash(password, 10),
    role: 'Employee',
  });
  await log(user.id, `Created account (${user.email})`);
  return { token: signToken(user), user };
}
