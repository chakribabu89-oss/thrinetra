import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler, makeKey } from '../src/lib/http';
import { isPushConfigured, sendBroadcastPush } from '../src/lib/push';
import { requireAdmin, requireAuth } from '../src/middleware/auth';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const broadcastLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false });

adminRouter.get('/members', asyncHandler(async (req, res) => {
  const query = z.string().trim().max(80).optional().parse(req.query.query);
  const members = await prisma.user.findMany({
    where: query ? { username: { contains: query, mode: 'insensitive' } } : undefined,
    select: { id: true, username: true, metroLine: true, shift: true, status: true, role: true, createdAt: true, invitedBy: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ members });
}));

adminRouter.patch('/members/:id/status', asyncHandler(async (req, res) => {
  const input = z.object({ status: z.enum(['VERIFIED', 'DEACTIVATED']) }).parse(req.body);
  if (req.params.id === req.user!.id && input.status !== 'VERIFIED') {
    return res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
  }
  const member = await prisma.user.update({ where: { id: req.params.id }, data: { status: input.status } });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'MEMBER_STATUS_CHANGED', entity: 'User', entityId: member.id, metadata: { status: input.status } } });
  const io = req.app.get('io');
  io?.to('admins').emit('admin:members', { action: 'status-changed', memberId: member.id, status: member.status });
  io?.to(`user:${member.id}`).emit('account:updated', { status: member.status });
  if (member.role === 'MEMBER' && member.status === 'VERIFIED') {
    io?.in(`user:${member.id}`).socketsJoin('members:verified');
  } else if (member.role === 'MEMBER') {
    io?.in(`user:${member.id}`).socketsLeave('members:verified');
  }
  if (input.status === 'DEACTIVATED') io?.in(`user:${member.id}`).disconnectSockets(true);
  res.json({ member: { id: member.id, username: member.username, status: member.status } });
}));

adminRouter.post('/activation-keys', asyncHandler(async (req, res) => {
  const input = z.object({ expiresInHours: z.number().int().min(1).max(168).default(24) }).parse(req.body ?? {});
  const record = await prisma.activationKey.create({
    data: {
      key: makeKey(),
      createdById: req.user!.id,
      expiresAt: new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000),
    },
  });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'ACTIVATION_KEY_GENERATED', entity: 'ActivationKey', entityId: record.id, metadata: { expiresInHours: input.expiresInHours } } });
  req.app.get('io')?.to('admins').emit('admin:invitations', { action: 'created', keyId: record.id, createdAt: record.createdAt });
  res.status(201).json({ key: record.key, expiresAt: record.expiresAt });
}));

adminRouter.get('/activation-keys', asyncHandler(async (_req, res) => {
  const keys = await prisma.activationKey.findMany({
    include: { createdBy: { select: { username: true } }, usedBy: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  res.json({ keys });
}));

adminRouter.get('/push-status', asyncHandler(async (_req, res) => {
  const devices = await prisma.deviceToken.findMany({
    where: { active: true },
    select: {
      id: true,
      platform: true,
      createdAt: true,
      lastSeenAt: true,
      user: { select: { id: true, username: true, status: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ activeDevices: devices.length, pushConfigured: isPushConfigured(), devices });
}));

adminRouter.post('/broadcast', broadcastLimiter, asyncHandler(async (req, res) => {
  const input = z.object({
    title: z.string().trim().min(3).max(80),
    body: z.string().trim().min(3).max(240),
  }).parse(req.body);
  const result = await sendBroadcastPush(input);
  if (!result.configured) {
    res.status(503).json({ error: 'Push notifications are not configured on the server.', ...result });
    return;
  }
  await prisma.auditLog.create({
    data: {
      actorId: req.user!.id,
      action: 'ADMIN_BROADCAST_SENT',
      entity: 'Notification',
      metadata: { title: input.title, body: input.body, sent: result.sent, failed: result.failed, total: result.total },
    },
  });
  req.app.get('io')?.to('admins').emit('admin:notifications', { action: 'broadcast-sent', ...result });
  res.json({ ok: true, ...result });
}));

adminRouter.get('/reports', asyncHandler(async (_req, res) => {
  const reports = await prisma.report.findMany({
    include: { votes: { select: { userId: true } }, comments: { orderBy: { createdAt: 'asc' } }, author: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({
    reports: reports.map((report) => ({
      ...report,
      comments: report.comments.map((comment) => ({
        id: comment.id,
        authorId: comment.authorId,
        author: 'Protected audit record',
        text: comment.body,
        createdAt: comment.createdAt,
      })),
    })),
  });
}));

adminRouter.get('/sos-events', asyncHandler(async (_req, res) => {
  const events = await prisma.sosEvent.findMany({
    include: { user: { select: { username: true, metroLine: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ events });
}));

adminRouter.get('/officers', asyncHandler(async (_req, res) => {
  const officers = await prisma.officer.findMany({ orderBy: [{ active: 'desc' }, { category: 'asc' }, { name: 'asc' }] });
  res.json({ officers });
}));

adminRouter.post('/officers', asyncHandler(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    rank: z.string().trim().min(2).max(100),
    unit: z.string().trim().min(2).max(150),
    designation: z.string().trim().min(2).max(150),
    category: z.enum(['EMERGENCY', 'WORKPLACE', 'SEXUAL_HARASSMENT', 'MISCONDUCT']),
    phone: z.string().trim().min(6).max(30),
    email: z.string().email(),
  }).parse(req.body);
  const officer = await prisma.officer.create({ data: { ...input, verifiedAt: new Date() } });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'OFFICER_CREATED', entity: 'Officer', entityId: officer.id } });
  req.app.get('io')?.to('admins').emit('admin:officers', { action: 'created', officerId: officer.id });
  req.app.get('io')?.to('members:verified').emit('officers:changed', { action: 'created', officerId: officer.id });
  res.status(201).json({ officer });
}));

adminRouter.patch('/officers/:id', asyncHandler(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    rank: z.string().trim().min(2).max(100),
    unit: z.string().trim().min(2).max(150),
    designation: z.string().trim().min(2).max(150),
    category: z.enum(['EMERGENCY', 'WORKPLACE', 'SEXUAL_HARASSMENT', 'MISCONDUCT']),
    phone: z.string().trim().max(30),
    email: z.union([z.string().email(), z.literal('')]),
    active: z.boolean(),
  }).parse(req.body);
  const officer = await prisma.officer.update({ where: { id: req.params.id }, data: { ...input, verifiedAt: new Date() } });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'OFFICER_UPDATED', entity: 'Officer', entityId: officer.id, metadata: { active: input.active } } });
  req.app.get('io')?.to('admins').emit('admin:officers', { action: 'updated', officerId: officer.id });
  req.app.get('io')?.to('members:verified').emit('officers:changed', { action: 'updated', officerId: officer.id });
  res.json({ officer });
}));

adminRouter.delete('/officers/:id', asyncHandler(async (req, res) => {
  const officer = await prisma.officer.update({ where: { id: req.params.id }, data: { active: false, verifiedAt: new Date() } });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'OFFICER_DEACTIVATED', entity: 'Officer', entityId: officer.id } });
  req.app.get('io')?.to('admins').emit('admin:officers', { action: 'deactivated', officerId: officer.id });
  req.app.get('io')?.to('members:verified').emit('officers:changed', { action: 'deactivated', officerId: officer.id });
  res.json({ officer });
}));

adminRouter.get('/audit-logs', asyncHandler(async (_req, res) => {
  const logs = await prisma.auditLog.findMany({ include: { actor: { select: { username: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ logs });
}));
