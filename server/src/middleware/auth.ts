import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { getToken, sendUnauthorized, verifyToken, type AuthPayload } from '../lib/auth';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
      user?: Awaited<ReturnType<typeof prisma.user.findUnique>>;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = getToken(req);
  if (!token) return sendUnauthorized(res);
  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status === 'DEACTIVATED' || user.role !== payload.role) {
      return res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
    }
    // Status is authorization state, not token identity. Read it from PostgreSQL on
    // every request so a PENDING → VERIFIED approval takes effect immediately.
    req.auth = { ...payload, status: user.status };
    req.user = user;
    next();
  } catch {
    return sendUnauthorized(res, 'Invalid or expired session.');
  }
}

export function requireVerified(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.status !== 'VERIFIED') {
    return res.status(403).json({ error: 'A verified member account is required.' });
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'ADMIN' || req.user.status !== 'VERIFIED') {
    return res.status(403).json({ error: 'An active administrator account is required.' });
  }
  next();
}
