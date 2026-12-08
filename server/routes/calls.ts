import { Router } from 'express';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth } from '../src/middleware/auth';

export const callsRouter = Router();

callsRouter.get('/history', requireAuth, asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const calls = await prisma.callHistory.findMany({
    where: { OR: [{ callerId: userId }, { calleeId: userId }] },
    orderBy: { startedAt: 'desc' },
    take: 100,
    include: {
      caller: { select: { username: true } },
      callee: { select: { username: true } },
    },
  });
  res.json({
    calls: calls.map((call) => ({
      id: call.id,
      callId: call.callId,
      direction: call.callerId === userId ? 'outgoing' : 'incoming',
      peerName: call.callerId === userId ? call.callee.username : call.caller.username,
      status: call.status,
      startedAt: call.startedAt,
      answeredAt: call.answeredAt,
      endedAt: call.endedAt,
      durationSeconds: call.durationSeconds,
    })),
  });
}));
