import { createHash, randomBytes } from 'node:crypto';
import { prisma } from './prisma';
import { signToken } from './auth';

const REFRESH_TOKEN_DAYS = 365;

export class InvalidRefreshTokenError extends Error {
  constructor() {
    super('Your saved session is no longer valid. Please sign in again.');
    this.name = 'InvalidRefreshTokenError';
  }
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function newRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export async function issueSession(user: { id: string; role: 'MEMBER' | 'ADMIN'; status: 'PENDING' | 'VERIFIED' | 'DEACTIVATED' }) {
  const refreshToken = newRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: { tokenHash: hashToken(refreshToken), userId: user.id, expiresAt },
  });
  return { token: signToken(user), refreshToken, refreshTokenExpiresAt: expiresAt.toISOString() };
}

export async function rotateRefreshToken(refreshToken: string) {
  const replacement = newRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);
  return prisma.$transaction(async (tx) => {
    const record = await tx.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (!record || record.revokedAt || record.expiresAt <= new Date() || record.user.status === 'DEACTIVATED') {
      throw new InvalidRefreshTokenError();
    }

    // Claim the token atomically so two simultaneous refreshes cannot both
    // rotate the same credential and mint independent replacement sessions.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) throw new InvalidRefreshTokenError();
    await tx.refreshToken.create({
      data: { tokenHash: hashToken(replacement), userId: record.userId, expiresAt },
    });
    return {
      token: signToken(record.user),
      refreshToken: replacement,
      refreshTokenExpiresAt: expiresAt.toISOString(),
    };
  });
}

export async function revokeRefreshToken(refreshToken: string) {
  if (!refreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
