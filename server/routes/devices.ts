import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth } from '../src/middleware/auth';

export const devicesRouter = Router();

devicesRouter.get('/push-status', requireAuth, asyncHandler(async (req, res) => {
  const devices = await prisma.deviceToken.findMany({
    where: { userId: req.user!.id, active: true },
    select: { id: true, platform: true, createdAt: true, lastSeenAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ activeDevices: devices.length, devices });
}));

const tokenSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  platform: z.enum(['ANDROID', 'WEB']).default('ANDROID'),
});

devicesRouter.post('/push-token', requireAuth, asyncHandler(async (req, res) => {
  const input = tokenSchema.parse(req.body);
  const token = await prisma.deviceToken.upsert({
    where: { token: input.token },
    create: { userId: req.user!.id, token: input.token, platform: input.platform, active: true },
    update: { userId: req.user!.id, platform: input.platform, active: true, lastSeenAt: new Date() },
  });
  res.json({ registered: true, id: token.id });
}));

devicesRouter.delete('/push-token', requireAuth, asyncHandler(async (req, res) => {
  const input = tokenSchema.parse(req.body ?? {});
  await prisma.deviceToken.updateMany({
    where: { token: input.token, userId: req.user!.id },
    data: { active: false },
  });
  res.status(204).end();
}));
