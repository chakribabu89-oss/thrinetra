import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'change-this-before-first-login';
  const admin = await prisma.user.upsert({
    where: { username: process.env.ADMIN_USERNAME ?? 'admin' },
    update: {},
    create: {
      username: process.env.ADMIN_USERNAME ?? 'admin',
      passwordHash: await bcrypt.hash(adminPassword, 12),
      role: 'ADMIN',
      status: 'VERIFIED',
      metroLine: 'All Lines',
      shift: 'B_SHIFT',
    },
  });

  const member = await prisma.user.upsert({
    where: { username: 'Ananya Sharma' },
    update: {},
    create: {
      username: 'Ananya Sharma',
      passwordHash: await bcrypt.hash('thrinetra-demo', 12),
      status: 'VERIFIED',
      metroLine: 'Blue Line',
      shift: 'B_SHIFT',
      invitedById: admin.id,
      nearbyVisibility: false,
    },
  });

  await prisma.contact.createMany({
    data: [
      { userId: member.id, name: 'Father', phone: '9876543210', relationship: 'Family', verified: true },
      { userId: member.id, name: 'Meera Nair', phone: '9811022345', relationship: 'CISF colleague', verified: true },
    ],
    skipDuplicates: true,
  });

  // Only authorized public contacts are seeded. Named senior women officers and Internal Committee
  // contacts must be supplied through an authorized CISF directory; none are invented here.
  const publicContacts = [
    { id: 'public-112', name: 'Emergency Response', rank: 'National emergency', unit: 'Government of India', designation: 'Immediate danger', category: 'EMERGENCY' as const, phone: '112', email: '' },
    { id: 'public-cisf-dmrc', name: 'CISF Unit DMRC Helpline', rank: '24×7 public helpline', unit: 'CISF · Delhi Metro Rail Corporation', designation: 'Metro security assistance', category: 'EMERGENCY' as const, phone: '155655', email: '' },
    { id: 'public-dmrc', name: 'DMRC Helpline', rank: '24×7 public helpline', unit: 'Delhi Metro Rail Corporation', designation: 'Metro travel and security assistance', category: 'EMERGENCY' as const, phone: '155370', email: 'helpline@dmrc.org' },
    { id: 'public-women', name: 'Women Helpline', rank: 'Public helpline', unit: 'Delhi/NCR emergency support', designation: 'Women safety assistance', category: 'EMERGENCY' as const, phone: '1091', email: '' },
    { id: 'public-police-metro', name: 'Delhi Police Metro', rank: 'Public helpline', unit: 'Delhi Police · Metro operations', designation: 'Metro police assistance', category: 'EMERGENCY' as const, phone: '1511', email: '' },
    { id: 'public-cisf-feedback', name: 'CISF HQ Public Feedback / PRO', rank: 'Official public contact', unit: 'Central Industrial Security Force', designation: 'Request authorized officer or Internal Committee details', category: 'WORKPLACE' as const, phone: '', email: 'dcpro@cisf.gov.in' },
  ];
  for (const contact of publicContacts) {
    await prisma.officer.upsert({
      where: { id: contact.id },
      update: { ...contact, verifiedAt: new Date(), active: true },
      create: { ...contact, verifiedAt: new Date() },
    });
  }

  console.log('Seed complete. Change the administrator password before any real deployment.');
}

main().catch((error) => { console.error(error); process.exit(1); }).finally(() => prisma.$disconnect());
