import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth, requireVerified } from '../src/middleware/auth';
import { distanceMeters, nearestMetroStation } from '../src/lib/stations';

export const nearbyRouter = Router();
nearbyRouter.use(requireAuth, requireVerified);

const LOCATION_MAX_AGE_MS = 15 * 60 * 1000;
const MAX_CANDIDATE_ACCURACY_M = 2000;

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
  nearbyVisibility: z.boolean(),
});

nearbyRouter.put('/location', asyncHandler(async (req, res) => {
  const input = locationSchema.parse(req.body);
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: input.nearbyVisibility
      ? {
          latitude: input.latitude,
          longitude: input.longitude,
          locationAccuracy: input.accuracy ?? null,
          locationSharedAt: new Date(),
          nearbyVisibility: true,
        }
      : {
          latitude: null,
          longitude: null,
          locationAccuracy: null,
          locationSharedAt: null,
          nearbyVisibility: false,
        },
    select: { latitude: true, longitude: true, locationAccuracy: true, locationSharedAt: true, nearbyVisibility: true },
  });

  res.json({
    location: user,
    station: user.latitude !== null && user.longitude !== null
      ? nearestMetroStation(user.latitude, user.longitude)
      : null,
  });
}));

nearbyRouter.delete('/location', asyncHandler(async (req, res) => {
  await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      latitude: null,
      longitude: null,
      locationAccuracy: null,
      locationSharedAt: null,
      nearbyVisibility: false,
    },
  });
  res.status(204).end();
}));

nearbyRouter.get('/', asyncHandler(async (req, res) => {
  const input = z.object({
    radiusKm: z.coerce.number().min(0.1).max(5).default(1),
  }).parse(req.query);

  const currentUser = req.user!;
  if (!currentUser.nearbyVisibility || currentUser.latitude === null || currentUser.longitude === null) {
    return res.status(400).json({ error: 'Turn on shift availability and share your current location first.' });
  }
  if (!currentUser.locationSharedAt || Date.now() - currentUser.locationSharedAt.getTime() > LOCATION_MAX_AGE_MS) {
    return res.status(410).json({ error: 'Your location is stale. Refresh your location and try again.' });
  }

  const candidates = await prisma.user.findMany({
    where: {
      id: { not: currentUser.id },
      status: 'VERIFIED',
      nearbyVisibility: true,
      shift: currentUser.shift,
      latitude: { not: null },
      longitude: { not: null },
      locationSharedAt: { gte: new Date(Date.now() - LOCATION_MAX_AGE_MS) },
      OR: [
        { locationAccuracy: null },
        { locationAccuracy: { lte: MAX_CANDIDATE_ACCURACY_M } },
      ],
    },
    select: {
      id: true,
      username: true,
      metroLine: true,
      shift: true,
      latitude: true,
      longitude: true,
      locationSharedAt: true,
    },
    take: 100,
  });

  const nearby = candidates
    .map((member) => {
      const exactDistanceM = distanceMeters(currentUser.latitude!, currentUser.longitude!, member.latitude!, member.longitude!);
      const station = nearestMetroStation(member.latitude!, member.longitude!);
      return {
        id: member.id,
        username: member.username,
        metroLine: member.metroLine,
        shift: member.shift,
        distanceKm: Number((exactDistanceM / 1000).toFixed(3)),
        stationName: station?.name ?? null,
        locationUpdatedAt: member.locationSharedAt,
      };
    })
    .filter((member) => member.distanceKm <= input.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 50);

  res.json({
    radiusKm: input.radiusKm,
    station: nearestMetroStation(currentUser.latitude, currentUser.longitude),
    locationUpdatedAt: currentUser.locationSharedAt,
    nearby,
  });
}));
