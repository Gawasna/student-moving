import crypto from 'node:crypto';
import { AuthActorType, StaffStatus } from '@prisma/client';
import { signJwt } from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';

export interface IssueSessionInput {
  actorType: AuthActorType;
  actorId: string;
  phone: string;
  displayName: string;
  role: 'customer' | 'staff' | 'coordinator';
  status?: StaffStatus;
  deviceId?: string | null;
  userAgent?: string | null;
  pushTokenId?: string | null;
}

export interface IssuedSessionTokens {
  sessionId: string;
  token: string;
  refreshToken: string;
  expiresAt: string;
}

export class SessionAuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'SessionAuthError';
  }
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

function getPolicyForActor(actorType: AuthActorType): {
  accessTtlSec: number;
  refreshTtlSec: number;
  singleActiveSession: boolean;
} {
  if (actorType === AuthActorType.STAFF) {
    return {
      accessTtlSec: ENV.AUTH_STAFF_ACCESS_TTL_SEC,
      refreshTtlSec: ENV.AUTH_STAFF_REFRESH_TTL_SEC,
      singleActiveSession: true,
    };
  }
  return {
    accessTtlSec: ENV.AUTH_CUSTOMER_ACCESS_TTL_SEC,
    refreshTtlSec: ENV.AUTH_CUSTOMER_REFRESH_TTL_SEC,
    singleActiveSession: false,
  };
}

async function signAccessTokenForSession(input: {
  sessionId: string;
  actorId: string;
  phone: string;
  displayName: string;
  role: 'customer' | 'staff' | 'coordinator';
  status?: StaffStatus;
  accessTtlSec: number;
}): Promise<string> {
  return signJwt(
    {
      sub: input.actorId,
      phone: input.phone,
      role: input.role,
      displayName: input.displayName,
      status: input.status,
      sid: input.sessionId,
    },
    ENV.AUTH_SECRET,
    { expiresInSeconds: input.accessTtlSec }
  );
}

/**
 * Issues a new stateful AuthSession (Access JWT + opaque Refresh Token).
 * Staff/Coordinator logins revoke prior active sessions to enforce single-device shift security.
 */
export async function issueAuthSession(input: IssueSessionInput): Promise<IssuedSessionTokens> {
  const policy = getPolicyForActor(input.actorType);
  const rawRefreshToken = generateRefreshToken();
  const refreshTokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + policy.refreshTtlSec * 1000);

  const session = await prisma.$transaction(async (tx) => {
    if (policy.singleActiveSession) {
      await tx.authSession.updateMany({
        where: {
          actorType: input.actorType,
          actorId: input.actorId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: 'NEW_LOGIN',
        },
      });
    }

    return tx.authSession.create({
      data: {
        actorType: input.actorType,
        actorId: input.actorId,
        role: input.role,
        refreshTokenHash,
        deviceId: input.deviceId?.slice(0, 128) ?? null,
        userAgent: input.userAgent?.slice(0, 255) ?? null,
        pushTokenId: input.pushTokenId ?? null,
        expiresAt,
        lastUsedAt: now,
      },
    });
  });

  const token = await signAccessTokenForSession({
    sessionId: session.id,
    actorId: input.actorId,
    phone: input.phone,
    displayName: input.displayName,
    role: input.role,
    status: input.status,
    accessTtlSec: policy.accessTtlSec,
  });

  return {
    sessionId: session.id,
    token,
    refreshToken: rawRefreshToken,
    expiresAt: session.expiresAt.toISOString(),
  };
}

/**
 * Verifies that a session ID referenced by an access JWT is still active in PostgreSQL.
 */
export async function isSessionActive(sessionId: string): Promise<boolean> {
  const session = await prisma.authSession.findUnique({
    where: { id: sessionId },
    select: { revokedAt: true, expiresAt: true },
  });
  if (!session) return false;
  if (session.revokedAt !== null) return false;
  if (session.expiresAt.getTime() <= Date.now()) return false;
  return true;
}

/**
 * Rotates a refresh token and returns a fresh Access JWT + Refresh Token pair.
 * Detects refresh token reuse and revokes all active sessions for that actor.
 * Customer sessions slide forward (up to refreshTtlSec); Staff sessions stay bounded by shift expiry.
 */
export async function refreshAuthSession(
  rawRefreshToken: string,
  meta?: { userAgent?: string | null; deviceId?: string | null }
): Promise<IssuedSessionTokens & { role: 'customer' | 'staff' | 'coordinator' }> {
  const refreshTokenHash = hashRefreshToken(rawRefreshToken);
  const existing = await prisma.authSession.findUnique({
    where: { refreshTokenHash },
  });

  if (!existing) {
    throw new SessionAuthError(401, 'AUTH_INVALID', 'Phiên làm việc không tồn tại hoặc không hợp lệ.');
  }

  const now = new Date();

  if (existing.revokedAt !== null) {
    if (existing.revokedReason === 'ROTATED') {
      await prisma.authSession.updateMany({
        where: {
          actorType: existing.actorType,
          actorId: existing.actorId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: 'TOKEN_REUSE_DETECTED',
        },
      });
    }
    throw new SessionAuthError(401, 'AUTH_REVOKED', 'Phiên làm việc đã bị thu hồi. Vui lòng đăng nhập lại.');
  }

  if (existing.expiresAt.getTime() <= now.getTime()) {
    await prisma.authSession.update({
      where: { id: existing.id },
      data: { revokedAt: now, revokedReason: 'EXPIRED' },
    });
    throw new SessionAuthError(401, 'AUTH_EXPIRED', 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.');
  }

  let phone: string;
  let displayName: string;
  let role: 'customer' | 'staff' | 'coordinator';
  let status: StaffStatus | undefined;

  if (existing.actorType === AuthActorType.CUSTOMER) {
    const customer = await prisma.customer.findUnique({ where: { id: existing.actorId } });
    if (!customer) {
      await prisma.authSession.update({
        where: { id: existing.id },
        data: { revokedAt: now, revokedReason: 'ACTOR_DELETED' },
      });
      throw new SessionAuthError(401, 'AUTH_INVALID', 'Tài khoản khách hàng không còn tồn tại.');
    }
    phone = customer.phone;
    displayName = customer.displayName;
    role = 'customer';
  } else {
    const staff = await prisma.staff.findUnique({ where: { id: existing.actorId } });
    if (!staff) {
      await prisma.authSession.update({
        where: { id: existing.id },
        data: { revokedAt: now, revokedReason: 'ACTOR_DELETED' },
      });
      throw new SessionAuthError(401, 'AUTH_INVALID', 'Tài khoản nhân sự không còn tồn tại.');
    }
    if (staff.status === 'INACTIVE') {
      await revokeAllActorSessions(AuthActorType.STAFF, staff.id, 'STAFF_INACTIVE');
      throw new SessionAuthError(403, 'STAFF_INACTIVE', 'Tài khoản nhân sự đã bị vô hiệu hóa.');
    }
    phone = staff.phone;
    displayName = staff.displayName;
    role = staff.role === 'COORDINATOR' ? 'coordinator' : 'staff';
    status = staff.status;
  }

  const policy = getPolicyForActor(existing.actorType);
  const nextRefreshToken = generateRefreshToken();
  const nextRefreshTokenHash = hashRefreshToken(nextRefreshToken);
  const nextExpiresAt =
    existing.actorType === AuthActorType.CUSTOMER
      ? new Date(now.getTime() + policy.refreshTtlSec * 1000)
      : existing.expiresAt;

  const rotatedSession = await prisma.$transaction(async (tx) => {
    const updateRes = await tx.authSession.updateMany({
      where: {
        id: existing.id,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
        revokedReason: 'ROTATED',
      },
    });

    if (updateRes.count === 0) {
      throw new SessionAuthError(401, 'AUTH_REVOKED', 'Phiên làm việc đã bị thu hồi hoặc đã được làm mới.');
    }

    return tx.authSession.create({
      data: {
        actorType: existing.actorType,
        actorId: existing.actorId,
        role,
        refreshTokenHash: nextRefreshTokenHash,
        deviceId: meta?.deviceId?.slice(0, 128) ?? existing.deviceId,
        userAgent: meta?.userAgent?.slice(0, 255) ?? existing.userAgent,
        pushTokenId: existing.pushTokenId,
        expiresAt: nextExpiresAt,
        lastUsedAt: now,
      },
    });
  });

  const token = await signAccessTokenForSession({
    sessionId: rotatedSession.id,
    actorId: existing.actorId,
    phone,
    displayName,
    role,
    status,
    accessTtlSec: policy.accessTtlSec,
  });

  return {
    sessionId: rotatedSession.id,
    token,
    refreshToken: nextRefreshToken,
    expiresAt: rotatedSession.expiresAt.toISOString(),
    role,
  };
}

async function deactivatePushTokenIfPresent(
  pushTokenId: string | null | undefined,
  rawPushToken?: string | null
): Promise<void> {
  if (pushTokenId) {
    await prisma.devicePushToken
      .updateMany({
        where: { id: pushTokenId, isActive: true },
        data: { isActive: false },
      })
      .catch(() => {});
  }
  if (rawPushToken) {
    await prisma.devicePushToken
      .updateMany({
        where: { tokenOrSubscription: rawPushToken, isActive: true },
        data: { isActive: false },
      })
      .catch(() => {});
  }
}

export async function revokeSessionById(
  sessionId: string,
  reason = 'LOGOUT',
  rawPushToken?: string | null
): Promise<void> {
  const existing = await prisma.authSession.findUnique({
    where: { id: sessionId },
    select: { id: true, revokedAt: true, pushTokenId: true },
  });
  if (!existing) return;

  if (existing.revokedAt === null) {
    await prisma.authSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  await deactivatePushTokenIfPresent(existing.pushTokenId, rawPushToken);
}

export async function revokeSessionByRefreshToken(
  rawRefreshToken: string,
  reason = 'LOGOUT',
  rawPushToken?: string | null
): Promise<void> {
  const refreshTokenHash = hashRefreshToken(rawRefreshToken);
  const existing = await prisma.authSession.findUnique({
    where: { refreshTokenHash },
    select: { id: true, revokedAt: true, pushTokenId: true },
  });
  if (!existing) {
    await deactivatePushTokenIfPresent(null, rawPushToken);
    return;
  }

  if (existing.revokedAt === null) {
    await prisma.authSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  await deactivatePushTokenIfPresent(existing.pushTokenId, rawPushToken);
}

export async function revokeAllActorSessions(
  actorType: AuthActorType,
  actorId: string,
  reason = 'LOGOUT_ALL'
): Promise<void> {
  await prisma.authSession.updateMany({
    where: {
      actorType,
      actorId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
      revokedReason: reason,
    },
  });
}
