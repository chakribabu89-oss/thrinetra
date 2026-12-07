import { Router } from 'express';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth } from '../src/middleware/auth';

export const officersRouter = Router();
officersRouter.use(requireAuth);

officersRouter.get('/', asyncHandler(async (_req, res) => {
  const officers = await prisma.officer.findMany({ where: { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  res.json({ officers });
}));
