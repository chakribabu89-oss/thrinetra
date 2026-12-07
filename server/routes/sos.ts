import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { asyncHandler } from '../src/lib/http';
import { requireAuth, requireVerified } from '../src/middleware/auth';

export const sosRouter = Router();
sosRouter.use(requireAuth, requireVerified);

const sosInput = z.object({
  eventId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracy: z.number().nonnegative().optional(),
  station: z.string().max(120).optional(),
  message: z.string().max(1200).optional(),
  triggerSource: z.enum(['manual', 'voice', 'widget']).optional(),
  triggeredAt: z.string().datetime().optional(),
  smsHandedToCarrier: z.boolean().optional(),
});

sosRouter.post('/', asyncHandler(async (req, res) => {
  const input = sosInput.parse(req.body);
  const contacts = await prisma.contact.findMany({ where: { userId: req.user!.id } });
  const data = {
    userId: req.user!.id,
    clientEventId: input.eventId,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy: input.accuracy,
    station: input.station,
    message: input.message,
    triggerSource: input.triggerSource,
    triggeredAt: input.triggeredAt ? new Date(input.triggeredAt) : null,
    smsHandedToCarrier: input.smsHandedToCarrier ?? false,
    contacted: contacts.length,
    status: 'RECEIVED_BY_SERVER',
  };
  const event = input.eventId
    ? await prisma.sosEvent.upsert({
        where: { userId_clientEventId: { userId: req.user!.id, clientEventId: input.eventId } },
        update: { status: 'RECEIVED_BY_SERVER' },
        create: data,
      })
    : await prisma.sosEvent.create({ data });

  await prisma.auditLog.create({
    data: { actorId: req.user!.id, action: 'SOS_RECEIVED', entity: 'SosEvent', entityId: event.id },
  });
  const io = req.app.get('io');
  const payload = {
    eventId: event.id,
    userId: event.userId,
    status: event.status,
    station: event.station,
    contacted: event.contacted,
    confirmed: event.confirmed,
    createdAt: event.createdAt,
  };
  io?.to(`user:${event.userId}`).emit('sos:received', payload);
  io?.to('admins').emit('sos:received', payload);
  res.status(input.eventId ? 200 : 201).json({
    event,
    delivery: {
      serverReceived: true,
      contactsAttempted: contacts.length,
      contactsConfirmed: 0,
      smsHandedToCarrier: input.smsHandedToCarrier ?? false,
      note: 'Server receipt is not proof that a contact received the alert. SMS is sent by the Android client; no official emergency service is contacted automatically.',
    },
  });
}));
