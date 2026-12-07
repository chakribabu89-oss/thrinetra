import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth, requireVerified } from '../src/middleware/auth';

export const nearbyRouter = Router();
nearbyRouter.use(requireAuth, requireVerified);

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

nearbyRouter.get('/', asyncHandler(async (req, res) => {
  const input = z.object({
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    radiusKm: z.coerce.number().min(0.1).max(5).default(1),
  }).parse(req.query);
  const candidates = await prisma.user.findMany({
    where: {
      id: { not: req.user!.id },
      status: 'VERIFIED',
      nearbyVisibility: true,
      shift: req.user!.shift,
      latitude: { not: null },
      longitude: { not: null },
    },
    select: { id: true, username: true, metroLine: true, shift: true, latitude: true, longitude: true, locationSharedAt: true },
  });
  const nearby = candidates
    .map((member) => ({ ...member, distanceKm: distanceKm(input.latitude, input.longitude, member.latitude!, member.longitude!) }))
    .filter((member) => member.distanceKm <= input.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map((member) => ({
      id: member.id,
      username: member.username,
      metroLine: member.metroLine,
      shift: member.shift,
      distanceKm: Number(member.distanceKm.toFixed(3)),
      // Precise coordinates are deliberately not returned to ordinary members.
    }));
  res.json({ nearby, radiusKm: input.radiusKm });
}));
