import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { prisma } from './prisma';

let firebaseApp: App | null = null;
let warnedMissingConfiguration = false;

function readServiceAccount(): ServiceAccount | null {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim();
  const encoded = process.env.FCM_SERVICE_ACCOUNT_BASE64?.trim();
  if (!raw && !encoded) return null;
  try {
    const parsed = JSON.parse(raw || Buffer.from(encoded!, 'base64').toString('utf8')) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) return null;
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key,
    };
  } catch {
    return null;
  }
}

export function isPushConfigured() {
  return readServiceAccount() !== null;
}

function getFirebaseApp(): App | null {
  if (firebaseApp) return firebaseApp;
  if (getApps().length) {
    firebaseApp = getApps()[0]!;
    return firebaseApp;
  }
  const serviceAccount = readServiceAccount();
  if (!serviceAccount) {
    if (!warnedMissingConfiguration) {
      console.warn('[push] FCM is not configured. Set FCM_SERVICE_ACCOUNT_JSON or FCM_SERVICE_ACCOUNT_BASE64 to enable closed-app call alerts.');
      warnedMissingConfiguration = true;
    }
    return null;
  }
  firebaseApp = initializeApp({
    credential: cert(serviceAccount),
    projectId: serviceAccount.projectId,
  });
  return firebaseApp;
}

async function activeTokens(userId: string) {
  return prisma.deviceToken.findMany({
    where: { userId, active: true },
    select: { id: true, token: true },
  });
}

async function deactivateToken(id: string) {
  await prisma.deviceToken.update({ where: { id }, data: { active: false } }).catch(() => undefined);
}

function isInvalidTokenError(error: unknown) {
  const code = (error as { code?: string } | undefined)?.code;
  return code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token';
}

export async function sendDataPush(userId: string, data: Record<string, string>, ttlSeconds = 45) {
  const app = getFirebaseApp();
  if (!app) return { configured: false, sent: 0 };
  const tokens = await activeTokens(userId);
  if (!tokens.length) return { configured: true, sent: 0 };
  const messaging = getMessaging(app);
  let sent = 0;
  for (const device of tokens) {
    try {
      await messaging.send({
        token: device.token,
        data,
        android: {
          priority: 'high',
          ttl: ttlSeconds * 1000,
        },
      });
      sent += 1;
      await prisma.deviceToken.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
    } catch (error) {
      if (isInvalidTokenError(error)) {
        await deactivateToken(device.id);
      } else {
        const code = (error as { code?: string } | undefined)?.code;
        console.warn('[push] Could not send a call update', code ?? (error instanceof Error ? error.message : 'unknown error'));
      }
    }
  }
  return { configured: true, sent };
}

/** Sends an administrator-authored notification to every active installed app. */
export async function sendBroadcastPush(input: { title: string; body: string }) {
  const app = getFirebaseApp();
  if (!app) return { configured: false, total: 0, sent: 0, failed: 0 };
  const devices = await prisma.deviceToken.findMany({
    where: { active: true },
    select: { id: true, token: true },
  });
  if (!devices.length) return { configured: true, total: 0, sent: 0, failed: 0 };

  const messaging = getMessaging(app);
  let sent = 0;
  let failed = 0;
  const batchSize = 500;
  for (let offset = 0; offset < devices.length; offset += batchSize) {
    const batch = devices.slice(offset, offset + batchSize);
    const response = await messaging.sendEachForMulticast({
      tokens: batch.map((device) => device.token),
      notification: { title: input.title, body: input.body },
      data: { type: 'admin_broadcast', title: input.title, body: input.body },
      android: {
        priority: 'high',
        notification: {
          icon: 'ic_notification',
          channelId: 'thrinetra_updates_v1',
          sound: 'default',
          defaultVibrateTimings: true,
        },
      },
    });
    response.responses.forEach((item, index) => {
      const device = batch[index];
      if (!device) return;
      if (item.success) {
        sent += 1;
        void prisma.deviceToken.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
      } else {
        failed += 1;
        if (isInvalidTokenError(item.error)) void deactivateToken(device.id);
      }
    });
  }
  return { configured: true, total: devices.length, sent, failed };
}

export function sendIncomingCallPush(input: {
  calleeId: string;
  callId: string;
  callerId: string;
  callerName: string;
}) {
  // Keep FCM data far below its 4 KB limit. The WebRTC offer is fetched from
  // the authenticated incoming-call endpoint only after the recipient opens
  // or answers the native call screen.
  return sendDataPush(input.calleeId, {
    type: 'nearby_call',
    callId: input.callId,
    callerId: input.callerId,
    callerName: input.callerName,
  });
}

export function sendCallCancelledPush(userId: string, callId: string) {
  return sendDataPush(userId, { type: 'nearby_call_cancelled', callId }, 15);
}
