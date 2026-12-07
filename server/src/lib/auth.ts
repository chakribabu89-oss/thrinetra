import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Request, Response } from 'express';
import type { User } from '@prisma/client';

const secret = process.env.JWT_SECRET ?? 'development-only-secret-change-me';

export interface AuthPayload {
  sub: string;
  role: User['role'];
  status: User['status'];
}

export function signToken(user: Pick<User, 'id' | 'role' | 'status'>) {
  return jwt.sign({ sub: user.id, role: user.role, status: user.status } satisfies AuthPayload, secret, {
    expiresIn: (process.env.JWT_EXPIRES_IN ?? '7d') as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, secret) as AuthPayload;
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function comparePassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function getToken(req: Request) {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

export function sendUnauthorized(res: Response, message = 'Authentication required.') {
  return res.status(401).json({ error: message });
}
