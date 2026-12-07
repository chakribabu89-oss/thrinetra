import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const prefix = 'QA Live Member ';
const officerPrefix = 'QA Test Officer ';

try {
  const users = await prisma.user.findMany({ where: { username: { startsWith: prefix } }, select: { id: true, username: true } });
  const userIds = users.map((user) => user.id);
  const officers = await prisma.officer.findMany({ where: { name: { startsWith: officerPrefix } }, select: { id: true } });
  const officerIds = officers.map((officer) => officer.id);

  for (const user of users) {
    await prisma.$transaction(async (tx) => {
      const reports = await tx.report.findMany({ where: { authorId: user.id }, select: { id: true } });
      const reportIds = reports.map((report) => report.id);
      const entityIds = [user.id, ...reportIds];

      await tx.comment.deleteMany({ where: { OR: [{ authorId: user.id }, { reportId: { in: reportIds } }] } });
      await tx.vote.deleteMany({ where: { OR: [{ userId: user.id }, { reportId: { in: reportIds } }] } });
      await tx.report.deleteMany({ where: { id: { in: reportIds } } });
      await tx.sosEvent.deleteMany({ where: { userId: user.id } });
      await tx.contact.deleteMany({ where: { userId: user.id } });
      await tx.activationKey.deleteMany({ where: { OR: [{ createdById: user.id }, { usedById: user.id }] } });
      await tx.auditLog.deleteMany({ where: { OR: [{ actorId: user.id }, { entityId: { in: entityIds } }] } });
      await tx.user.delete({ where: { id: user.id } });
    });
    console.log(`Removed ${user.username}`);
  }

  if (officerIds.length) {
    await prisma.$transaction(async (tx) => {
      await tx.auditLog.deleteMany({ where: { entityId: { in: officerIds } } });
      await tx.officer.deleteMany({ where: { id: { in: officerIds } } });
    });
    console.log(`Removed ${officerIds.length} QA officer record(s)`);
  }

  if (!users.length && !officerIds.length) console.log('No live QA records found.');
} finally {
  await prisma.$disconnect();
}
