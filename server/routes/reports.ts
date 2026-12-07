import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth, requireVerified } from '../src/middleware/auth';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireVerified);

function emitReportChanged(req: Request, action: string, reportId: string) {
  const io = req.app.get('io');
  io?.to('members:verified').emit('reports:changed', { action, reportId });
  io?.to('admins').emit('reports:changed', { action, reportId });
}

reportsRouter.get('/', asyncHandler(async (req, res) => {
  const reports = await prisma.report.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      votes: { select: { userId: true } },
      comments: { orderBy: { createdAt: 'asc' }, include: { author: { select: { username: true } } } },
    },
  });
  res.json({
    reports: reports.map((report) => ({
      id: report.id,
      person: report.person,
      role: report.role,
      metroLine: report.metroLine,
      reason: report.reason,
      votes: report.votes.length,
      voted: report.votes.some((vote) => vote.userId === req.user!.id),
      escalated: report.escalated,
      flagged: report.flagged,
      createdAt: report.createdAt,
      comments: report.comments.map((comment) => ({ id: comment.id, text: comment.body, author: 'Verified member', createdAt: comment.createdAt })),
    })),
    disclaimer: 'Reports are unverified allegations. Votes trigger authorized review, not a finding of guilt.',
  });
}));

reportsRouter.post('/', asyncHandler(async (req, res) => {
  const input = z.object({
    person: z.string().trim().min(2).max(100),
    role: z.string().trim().max(100).optional(),
    metroLine: z.string().trim().min(2).max(80),
    reason: z.string().trim().min(20).max(600),
  }).parse(req.body);
  const report = await prisma.$transaction(async (tx) => {
    const created = await tx.report.create({ data: { ...input, authorId: req.user!.id } });
    await tx.vote.create({ data: { reportId: created.id, userId: req.user!.id } });
    return created;
  });
  emitReportChanged(req, 'created', report.id);
  res.status(201).json({ report: { ...report, votes: 1, voted: true } });
}));

reportsRouter.post('/:id/vote', asyncHandler(async (req, res) => {
  const reportId = req.params.id;
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  try {
    await prisma.vote.create({ data: { reportId, userId: req.user!.id } });
  } catch {
    return res.status(409).json({ error: 'You have already supported this report.' });
  }

  const votes = await prisma.vote.count({ where: { reportId } });
  const shouldEscalate = votes >= 6 && !report.escalated;
  const updated = await prisma.report.update({ where: { id: reportId }, data: { escalated: report.escalated || votes >= 6 } });
  if (shouldEscalate) {
    await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'REPORT_ESCALATED', entity: 'Report', entityId: reportId, metadata: { votes } } });
    const io = req.app.get('io');
    io?.to('admins').emit('report:escalated', { reportId, votes, message: 'A report reached six verified votes and requires authorized review.' });
  }
  emitReportChanged(req, 'voted', reportId);
  res.json({ report: { ...updated, votes, voted: true } });
}));

reportsRouter.post('/:id/comments', asyncHandler(async (req, res) => {
  const input = z.object({ text: z.string().trim().min(2).max(300) }).parse(req.body);
  const comment = await prisma.comment.create({ data: { reportId: req.params.id, authorId: req.user!.id, body: input.text } });
  emitReportChanged(req, 'commented', req.params.id);
  res.status(201).json({ comment: { id: comment.id, text: comment.body, author: 'Verified member', createdAt: comment.createdAt } });
}));

reportsRouter.post('/:id/flag', asyncHandler(async (req, res) => {
  const report = await prisma.report.update({ where: { id: req.params.id }, data: { flagged: true } });
  await prisma.auditLog.create({ data: { actorId: req.user!.id, action: 'REPORT_FLAGGED', entity: 'Report', entityId: report.id } });
  emitReportChanged(req, 'flagged', report.id);
  res.json({ flagged: true });
}));
