import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth } from '../src/middleware/auth';

export const contactsRouter = Router();
contactsRouter.use(requireAuth);

contactsRouter.get('/', asyncHandler(async (req, res) => {
  const contacts = await prisma.contact.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'asc' } });
  res.json({ contacts });
}));

contactsRouter.post('/', asyncHandler(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
    relationship: z.string().trim().max(60).optional(),
  }).parse(req.body);
  const existing = await prisma.contact.findUnique({
    where: { userId_phone: { userId: req.user!.id, phone: input.phone } },
  });
  if (existing) return res.status(409).json({ error: 'That number is already in your trusted contacts.' });
  const count = await prisma.contact.count({ where: { userId: req.user!.id } });
  if (count >= 4) return res.status(400).json({ error: 'A maximum of four trusted contacts is allowed.' });
  const contact = await prisma.contact.create({ data: { ...input, userId: req.user!.id } });
  req.app.get('io')?.to(`user:${req.user!.id}`).emit('contacts:changed', { action: 'created', contactId: contact.id });
  res.status(201).json({ contact });
}));

contactsRouter.delete('/:id', asyncHandler(async (req, res) => {
  const deleted = await prisma.contact.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!deleted.count) return res.status(404).json({ error: 'Trusted contact not found.' });
  req.app.get('io')?.to(`user:${req.user!.id}`).emit('contacts:changed', { action: 'deleted', contactId: req.params.id });
  res.status(204).end();
}));
