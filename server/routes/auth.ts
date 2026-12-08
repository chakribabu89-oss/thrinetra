import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { comparePassword, hashPassword } from '../src/lib/auth';
import { issueSession, InvalidRefreshTokenError, revokeRefreshToken, rotateRefreshToken } from '../src/lib/session';
import { asyncHandler, makeKey } from '../src/lib/http';
import { requireAdmin, requireAuth, requireVerified } from '../src/middleware/auth';

export const authRouter = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
const adminLoginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

const registerSchema = z.object({
  username: z.string().trim().min(3).max(60),
  password: z.string().min(8).max(128),
  metroLine: z.string().trim().min(2).max(80),
  activationKey: z.string().trim().toUpperCase(),
});

authRouter.post('/register', asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await prisma.user.findUnique({ where: { username: input.username } });
  if (existing) return res.status(409).json({ error: 'That username is already registered. Use your exact CISF nameplate name.' });

  const key = await prisma.activationKey.findUnique({ where: { key: input.activationKey } });
  if (!key || key.usedAt || key.expiresAt < new Date()) {
    return res.status(400).json({ error: 'Activation key is invalid, expired or already used.' });
  }

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        username: input.username,
        passwordHash,
        metroLine: input.metroLine,
        status: 'VERIFIED',
        invitedById: key.createdById,
      },
    });
    await tx.activationKey.update({ where: { id: key.id }, data: { usedAt: new Date(), usedById: created.id } });
    await tx.auditLog.create({ data: { actorId: key.createdById, action: 'MEMBER_REGISTERED', entity: 'User', entityId: created.id } });
    return created;
  });

  const io = req.app.get('io');
  io?.to('admins').emit('admin:members', { action: 'registered', memberId: user.id, status: user.status });
  io?.to('admins').emit('admin:invitations', { action: 'used', keyId: key.id, memberId: user.id });
  return res.status(201).json({ ...(await issueSession(user)), user: publicUser(user) });
}));

authRouter.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const input = z.object({ username: z.string().trim(), password: z.string() }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { username: input.username } });
  if (!user || !(await comparePassword(input.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  if (user.status === 'DEACTIVATED') return res.status(403).json({ error: 'This account has been deactivated.' });
  if (user.role === 'ADMIN') return res.status(403).json({ error: 'Administrator accounts must use the separate admin sign-in.' });
  return res.json({ ...(await issueSession(user)), user: publicUser(user) });
}));

// Administrators use a distinct credential-only endpoint. A member token can never be upgraded here.
authRouter.post('/admin/login', adminLoginLimiter, asyncHandler(async (req, res) => {
  const input = z.object({ username: z.string().trim().min(1), password: z.string().min(1) }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { username: input.username } });
  if (!user || !(await comparePassword(input.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid administrator username or password.' });
  }
  if (user.role !== 'ADMIN') return res.status(403).json({ error: 'This account does not have administrator access.' });
  if (user.status !== 'VERIFIED') return res.status(403).json({ error: 'This administrator account is not active.' });
  return res.json({ ...(await issueSession(user)), user: publicUser(user) });
}));

authRouter.post('/refresh', refreshLimiter, asyncHandler(async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().min(16).max(512) }).parse(req.body);
  try {
    const session = await rotateRefreshToken(refreshToken);
    res.json(session);
  } catch (error) {
    if (error instanceof InvalidRefreshTokenError) {
      res.status(401).json({ error: error.message });
      return;
    }
    throw error;
  }
}));

authRouter.post('/logout', refreshLimiter, asyncHandler(async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().min(16).max(512) }).parse(req.body);
  await revokeRefreshToken(refreshToken);
  res.status(204).end();
}));

authRouter.get('/admin/me', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user!) });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user!) });
}));

authRouter.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  const input = z.object({ shift: z.enum(['A_SHIFT', 'B_SHIFT', 'C_SHIFT']) }).parse(req.body);
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: { shift: input.shift },
  });
  req.app.get('io')?.to('members:verified').emit('nearby:changed', { userId: user.id });
  res.json({ user: publicUser(user) });
}));

authRouter.post('/activation-keys', requireAuth, requireVerified, asyncHandler(async (req, res) => {
  const key = makeKey();
  const record = await prisma.activationKey.create({
    data: { key, createdById: req.user!.id, expiresAt: new Date(Date.now() + 30_000) },
  });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'ACTIVATION_KEY_GENERATED', entity: 'ActivationKey', entityId: record.id } });
  const io = req.app.get('io');
  io?.to('admins').emit('admin:invitations', { action: 'created', keyId: record.id, createdAt: record.createdAt });
  res.status(201).json({ key: record.key, expiresAt: record.expiresAt });
}));

function publicUser(user: NonNullable<Awaited<ReturnType<typeof prisma.user.findUnique>>>) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    status: user.status,
    metroLine: user.metroLine,
    shift: user.shift,
    nearbyVisibility: user.nearbyVisibility,
    createdAt: user.createdAt,
  };
}
