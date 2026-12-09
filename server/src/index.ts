import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createServer } from 'node:http';
import path from 'node:path';
import { Server, type Socket } from 'socket.io';
import { authRouter } from '../routes/auth';
import { contactsRouter } from '../routes/contacts';
import { sosRouter } from '../routes/sos';
import { nearbyRouter } from '../routes/nearby';
import { reportsRouter } from '../routes/reports';
import { officersRouter } from '../routes/officers';
import { adminRouter } from '../routes/admin';
import { devicesRouter } from '../routes/devices';
import { callsRouter } from '../routes/calls';
import { errorHandler } from './middleware/error';
import { requireAuth, requireVerified } from './middleware/auth';
import { verifyToken } from './lib/auth';
import { prisma } from './lib/prisma';
import { distanceMeters } from './lib/stations';
import { isPushConfigured, sendCallCancelledPush, sendIncomingCallPush } from './lib/push';

const app = express();
const httpServer = createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN;
const io = new Server(httpServer, clientOrigin ? { cors: { origin: clientOrigin, credentials: true } } : {});

app.set('io', io);

type CallAck = (response: { ok: boolean; error?: string; pushConfigured?: boolean; pushSent?: number }) => void;
type CallSignal = {
  description?: { type: string; sdp?: string };
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
};
interface ActiveCall {
  id: string;
  callerId: string;
  calleeId: string;
  callerName: string;
  offer: { type: string; sdp: string };
  status: 'ringing' | 'accepted';
  createdAt: number;
  answeredAt?: number;
  timeout: NodeJS.Timeout;
}

const activeCalls = new Map<string, ActiveCall>();
const CALL_RING_TIMEOUT_MS = 45_000;

app.use(helmet());
if (clientOrigin) app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'thrinetra-api', pushConfigured: isPushConfigured(), time: new Date().toISOString() }));
app.use('/api/auth', authRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/sos', sosRouter);
app.use('/api/nearby', nearbyRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/officers', officersRouter);
app.use('/api/admin', adminRouter);
app.use('/api/devices', devicesRouter);
app.use('/api/calls', callsRouter);

app.post('/api/calls/:callId/decline', requireAuth, requireVerified, (req, res) => {
  const call = activeCalls.get(req.params.callId);
  if (!call || call.calleeId !== req.user!.id || call.status !== 'ringing') {
    res.status(404).json({ error: 'This call is no longer available.' });
    return;
  }
  finishCall(call.id, 'declined');
  res.json({ ok: true });
});

app.get('/api/calls/:callId/incoming', requireAuth, requireVerified, (req, res) => {
  const call = activeCalls.get(req.params.callId);
  if (!call || call.calleeId !== req.user!.id || call.status !== 'ringing') {
    res.status(404).json({ error: 'This call is no longer available.' });
    return;
  }
  res.set('Cache-Control', 'no-store');
  res.json({
    callId: call.id,
    caller: { id: call.callerId, username: call.callerName },
    offer: call.offer,
    expiresAt: new Date(call.createdAt + CALL_RING_TIMEOUT_MS).toISOString(),
  });
});

// Serve the built web app from the same origin as the API. This removes the
// extra preview/reverse-proxy hop and keeps HTTP, Socket.IO and static assets
// on one port for both local and hosted deployments.
const clientDist = path.resolve(process.cwd(), '..', 'dist');
app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use(express.static(clientDist));
app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
app.use(errorHandler);

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) return next(new Error('Authentication required.'));
  try {
    const auth = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: auth.sub }, select: { id: true, role: true, status: true } });
    if (!user || user.status === 'DEACTIVATED' || user.role !== auth.role) {
      return next(new Error('Session is no longer valid.'));
    }
    socket.data.auth = { ...auth, status: user.status };
    next();
  } catch {
    next(new Error('Invalid authentication token.'));
  }
});

function finishCall(callId: string, reason: string) {
  const call = activeCalls.get(callId);
  if (!call) return;
  clearTimeout(call.timeout);
  activeCalls.delete(callId);
  io.to(`user:${call.callerId}`).emit('call:ended', { callId, reason });
  io.to(`user:${call.calleeId}`).emit('call:ended', { callId, reason });

  const endedAt = new Date();
  const durationSeconds = call.answeredAt
    ? Math.max(0, Math.floor((endedAt.getTime() - call.answeredAt) / 1000))
    : 0;
  const status = reason === 'declined'
    ? 'DECLINED'
    : reason === 'cancelled'
      ? 'CANCELLED'
      : reason === 'failed'
        ? 'FAILED'
        : call.status === 'accepted'
          ? 'ENDED'
          : 'MISSED';
  void prisma.callHistory.updateMany({
    where: { callId },
    data: { status, endedAt, durationSeconds },
  }).catch((error) => console.warn('[calls] Could not update call history', error));
  void sendCallCancelledPush(call.calleeId, callId).catch(() => undefined);
}

function userHasActiveCall(userId: string) {
  return [...activeCalls.values()].some((call) => call.callerId === userId || call.calleeId === userId);
}

async function canCallNearbyMember(callerId: string, calleeId: string) {
  const [caller, callee] = await Promise.all([
    prisma.user.findUnique({ where: { id: callerId } }),
    prisma.user.findUnique({ where: { id: calleeId } }),
  ]);
  if (!caller || !callee
    || caller.role !== 'MEMBER' || callee.role !== 'MEMBER'
    || caller.status !== 'VERIFIED' || callee.status !== 'VERIFIED'
    || caller.shift !== callee.shift
    || !caller.nearbyVisibility || !callee.nearbyVisibility
    || caller.latitude === null || caller.longitude === null
    || callee.latitude === null || callee.longitude === null) {
    return false;
  }
  return distanceMeters(caller.latitude, caller.longitude, callee.latitude, callee.longitude) <= 5000;
}

function registerCallHandlers(socket: Socket) {
  const auth = socket.data.auth as { sub: string; role: string; status: string };

  socket.on('call:invite', async (payload: {
    callId?: unknown;
    toUserId?: unknown;
    offer?: unknown;
  }, ack?: CallAck) => {
    try {
      const callId = typeof payload?.callId === 'string' ? payload.callId : '';
      const toUserId = typeof payload?.toUserId === 'string' ? payload.toUserId : '';
      const offer = payload?.offer as { type?: unknown; sdp?: unknown } | undefined;
      if (!callId || callId.length > 100 || !toUserId || toUserId === auth.sub
        || !offer || offer.type !== 'offer' || typeof offer.sdp !== 'string') {
        throw new Error('Invalid call invitation.');
      }
      if (auth.role !== 'MEMBER' || auth.status !== 'VERIFIED') throw new Error('A verified member account is required.');
      if (activeCalls.has(callId) || userHasActiveCall(auth.sub) || userHasActiveCall(toUserId)) {
        throw new Error('One of the members is already in a call.');
      }
      if (!(await canCallNearbyMember(auth.sub, toUserId))) {
        throw new Error('Calls are available only between opted-in, verified members on the same shift within 5 km.');
      }
      const [callee, caller] = await Promise.all([
        prisma.user.findUnique({ where: { id: toUserId }, select: { username: true } }),
        prisma.user.findUnique({ where: { id: auth.sub }, select: { username: true } }),
      ]);
      if (!callee) throw new Error('That member is no longer available.');
      const callerName = caller?.username ?? 'Nearby member';
      const normalizedOffer = { type: 'offer', sdp: offer.sdp };
      const call: ActiveCall = {
        id: callId,
        callerId: auth.sub,
        calleeId: toUserId,
        callerName,
        offer: normalizedOffer,
        status: 'ringing',
        createdAt: Date.now(),
        timeout: setTimeout(() => finishCall(callId, 'timeout'), CALL_RING_TIMEOUT_MS),
      };
      activeCalls.set(callId, call);
      await prisma.callHistory.create({
        data: { callId, callerId: auth.sub, calleeId: toUserId, status: 'MISSED', startedAt: new Date(call.createdAt) },
      }).catch((error) => console.warn('[calls] Could not create call history', error));
      io.to(`user:${toUserId}`).emit('call:incoming', {
        callId,
        caller: { id: auth.sub, username: callerName },
        offer: normalizedOffer,
      });
      const pushResult = await sendIncomingCallPush({
        calleeId: toUserId,
        callId,
        callerId: auth.sub,
        callerName,
      }).catch(() => ({ configured: false, sent: 0 }));
      if (pushResult.sent === 0) {
        console.warn('[calls] Incoming call push reached no active device tokens', { callId, configured: pushResult.configured });
      }
      ack?.({ ok: true, pushConfigured: pushResult.configured, pushSent: pushResult.sent });
    } catch (cause) {
      ack?.({ ok: false, error: cause instanceof Error ? cause.message : 'Could not start the call.' });
    }
  });

  socket.on('call:accept', (payload: { callId?: unknown } | undefined, ack?: CallAck) => {
    const call = typeof payload?.callId === 'string' ? activeCalls.get(payload.callId) : undefined;
    if (!call || call.calleeId !== auth.sub || call.status !== 'ringing') {
      ack?.({ ok: false, error: 'This call is no longer available.' });
      return;
    }
    clearTimeout(call.timeout);
    call.status = 'accepted';
    call.answeredAt = Date.now();
    void prisma.callHistory.updateMany({
      where: { callId: call.id },
      data: { status: 'ANSWERED', answeredAt: new Date(call.answeredAt) },
    }).catch((error) => console.warn('[calls] Could not mark call answered', error));
    io.to(`user:${call.callerId}`).emit('call:accepted', { callId: call.id });
    void sendCallCancelledPush(call.calleeId, call.id).catch(() => undefined);
    ack?.({ ok: true });
  });

  socket.on('call:signal', (payload: { callId?: unknown; toUserId?: unknown; signal?: unknown } | undefined, ack?: CallAck) => {
    const call = typeof payload?.callId === 'string' ? activeCalls.get(payload.callId) : undefined;
    if (!call || call.status !== 'accepted' || (auth.sub !== call.callerId && auth.sub !== call.calleeId)) {
      ack?.({ ok: false, error: 'Call session not found.' });
      return;
    }
    const targetId = auth.sub === call.callerId ? call.calleeId : call.callerId;
    if (payload?.toUserId !== targetId || !payload.signal || typeof payload.signal !== 'object') {
      ack?.({ ok: false, error: 'Invalid call signal.' });
      return;
    }
    io.to(`user:${targetId}`).emit('call:signal', { callId: call.id, signal: payload.signal as CallSignal });
    ack?.({ ok: true });
  });

  socket.on('call:end', (payload: { callId?: unknown; reason?: unknown } | undefined, ack?: CallAck) => {
    const call = typeof payload?.callId === 'string' ? activeCalls.get(payload.callId) : undefined;
    if (!call || (auth.sub !== call.callerId && auth.sub !== call.calleeId)) {
      ack?.({ ok: false, error: 'Call session not found.' });
      return;
    }
    const allowedReasons = new Set(['ended', 'declined', 'cancelled', 'failed']);
    const reason = typeof payload?.reason === 'string' && allowedReasons.has(payload.reason) ? payload.reason : 'ended';
    finishCall(call.id, reason);
    ack?.({ ok: true });
  });
}

io.on('connection', (socket) => {
  const auth = socket.data.auth;
  socket.join(`user:${auth.sub}`);
  if (auth.role === 'ADMIN' && auth.status === 'VERIFIED') socket.join('admins');
  if (auth.role === 'MEMBER' && auth.status === 'VERIFIED') socket.join('members:verified');
  socket.on('sos:subscribe', () => socket.join(`user:${auth.sub}`));
  registerCallHandlers(socket);
  socket.on('disconnect', () => {
    for (const call of [...activeCalls.values()]) {
      if (call.callerId === auth.sub || call.calleeId === auth.sub) finishCall(call.id, 'ended');
    }
  });
});

const port = Number(process.env.PORT ?? 4000);
httpServer.listen(port, '0.0.0.0', () => {
  console.log(`THRINETRA API listening on port ${port}`);
});
