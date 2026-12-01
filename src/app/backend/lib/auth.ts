import jwt, { type SignOptions } from 'jsonwebtoken';
import type { NextRequest } from 'next/server';
import { User, type UserDoc } from '../models';
import { config } from '../config';
import { HttpError } from './http';
import type { Role } from '../models/constants';

export function signToken(user: UserDoc): string {
  return jwt.sign({ sub: user.id }, config.jwtSecret, {
    expiresIn: config.jwtExpires as SignOptions['expiresIn'],
  });
}

// Loads the current user from the Bearer token; rejects missing/expired tokens
// and deactivated accounts — session validation lives here.
export async function requireAuth(req: NextRequest): Promise<UserDoc> {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Not authenticated');
  let sub: string;
  try {
    sub = (jwt.verify(token, config.jwtSecret) as jwt.JwtPayload).sub as string;
  } catch {
    throw new HttpError(401, 'Session expired — please log in again');
  }
  const user = await User.findById(sub);
  if (!user) throw new HttpError(401, 'Session expired — please log in again');
  if (user.status !== 'Active') throw new HttpError(403, 'This account has been deactivated');
  return user;
}

export function requireRole(user: UserDoc, ...roles: Role[]): void {
  if (!roles.includes(user.role)) {
    throw new HttpError(403, `Requires role: ${roles.join(' or ')}`);
  }
}

/** Auth + role check in one call. */
export async function authorize(req: NextRequest, ...roles: Role[]): Promise<UserDoc> {
  const user = await requireAuth(req);
  if (roles.length) requireRole(user, ...roles);
  return user;
}
