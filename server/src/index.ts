import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createServer } from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import { authRouter } from '../routes/auth';
import { contactsRouter } from '../routes/contacts';
import { sosRouter } from '../routes/sos';
import { nearbyRouter } from '../routes/nearby';
import { reportsRouter } from '../routes/reports';
import { officersRouter } from '../routes/officers';
import { adminRouter } from '../routes/admin';
import { errorHandler } from './middleware/error';
import { verifyToken } from './lib/auth';
import { prisma } from './lib/prisma';

const app = express();
const httpServer = createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN;
const io = new Server(httpServer, clientOrigin ? { cors: { origin: clientOrigin, credentials: true } } : {});

app.set('io', io);
app.use(helmet());
if (clientOrigin) app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'thrinetra-api', time: new Date().toISOString() }));
app.use('/api/auth', authRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/sos', sosRouter);
app.use('/api/nearby', nearbyRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/officers', officersRouter);
app.use('/api/admin', adminRouter);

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

io.on('connection', (socket) => {
  const auth = socket.data.auth;
  socket.join(`user:${auth.sub}`);
  if (auth.role === 'ADMIN' && auth.status === 'VERIFIED') socket.join('admins');
  if (auth.role === 'MEMBER' && auth.status === 'VERIFIED') socket.join('members:verified');
  socket.on('sos:subscribe', () => socket.join(`user:${auth.sub}`));
});

const port = Number(process.env.PORT ?? 4000);
httpServer.listen(port, '0.0.0.0', () => {
  console.log(`THRINETRA API listening on port ${port}`);
});
