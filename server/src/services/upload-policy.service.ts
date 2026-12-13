import { ENV } from '../config/env';
import { prisma } from '../db/prisma';
import { getStorage } from '../storage';
import { classifyError } from '../utils/error-classifier';
import { createLogger } from '../utils/logger';

const uploadPolicyLogger = createLogger('UploadPolicy');
const SWEEP_ERROR_COOLDOWN_MS = 60_000;

export class UploadPolicyError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'UploadPolicyError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface UploadPolicyConfig {
  enforce: boolean;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  maxConcurrentPerUser: number;
  shortCapBytes: number;
  shortCapCount: number;
  shortCapWindowMs: number;
  longCapBytes: number;
  longCapCount: number;
  orphanTtlMs: number;
  strikeLimit: number;
  strikeWindowMs: number;
  banDurationMs: number;
}

export function getUploadPolicyConfig(): UploadPolicyConfig {
  return {
    enforce: ENV.UPLOAD_POLICY_ENFORCE,
    rateLimitMax: ENV.UPLOAD_RATE_LIMIT_MAX,
    rateLimitWindowMs: ENV.UPLOAD_RATE_LIMIT_WINDOW_SEC * 1000,
    maxConcurrentPerUser: ENV.UPLOAD_MAX_CONCURRENT_PER_USER,
    shortCapBytes: ENV.UPLOAD_SHORT_CAP_MB * 1024 * 1024,
    shortCapCount: ENV.UPLOAD_SHORT_CAP_COUNT,
    shortCapWindowMs: ENV.UPLOAD_SHORT_CAP_WINDOW_HOURS * 60 * 60 * 1000,
    longCapBytes: ENV.UPLOAD_LONG_CAP_MB * 1024 * 1024,
    longCapCount: ENV.UPLOAD_LONG_CAP_COUNT,
    orphanTtlMs: ENV.UPLOAD_ORPHAN_TTL_MINUTES * 60 * 1000,
    strikeLimit: ENV.UPLOAD_STRIKE_LIMIT,
    strikeWindowMs: ENV.UPLOAD_STRIKE_WINDOW_MINUTES * 60 * 1000,
    banDurationMs: ENV.UPLOAD_BAN_MINUTES * 60 * 1000,
  };
}

const rateLimitBuckets = new Map<string, number[]>();
const activeUploads = new Map<string, number>();

export function resetInMemoryUploadPolicyState(): void {
  rateLimitBuckets.clear();
  activeUploads.clear();
}

export function acquireConcurrencySlot(customerId: string): () => void {
  const cfg = getUploadPolicyConfig();
  const current = activeUploads.get(customerId) ?? 0;
  if (current >= cfg.maxConcurrentPerUser) {
    throw new UploadPolicyError(
      429,
      'UPLOAD_CONCURRENCY_EXCEEDED',
      'Too many concurrent uploads. Please wait for current uploads to finish.',
      5
    );
  }
  activeUploads.set(customerId, current + 1);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const latest = activeUploads.get(customerId) ?? 0;
    if (latest <= 1) {
      activeUploads.delete(customerId);
    } else {
      activeUploads.set(customerId, latest - 1);
    }
  };
}

export async function checkAndConsumeRateLimit(
  customerId: string,
  now: Date = new Date()
): Promise<void> {
  const cfg = getUploadPolicyConfig();
  const nowMs = now.getTime();
  const cutoff = nowMs - cfg.rateLimitWindowMs;

  const existing = rateLimitBuckets.get(customerId) ?? [];
  const valid = existing.filter((ts) => ts > cutoff);

  if (valid.length >= cfg.rateLimitMax) {
    rateLimitBuckets.set(customerId, valid);
    const oldest = valid[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + cfg.rateLimitWindowMs - nowMs) / 1000));
    await recordUploadStrike(customerId, 'RATE_LIMIT_EXCEEDED', now);
    throw new UploadPolicyError(
      429,
      'UPLOAD_RATE_LIMIT_EXCEEDED',
      `Upload rate limit exceeded. Try again in ${retryAfterSeconds}s.`,
      retryAfterSeconds
    );
  }

  valid.push(nowMs);
  rateLimitBuckets.set(customerId, valid);
}

export async function assertNotUploadBanned(
  customerId: string,
  now: Date = new Date()
): Promise<void> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { uploadBlockedUntil: true },
  });

  if (customer?.uploadBlockedUntil && customer.uploadBlockedUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((customer.uploadBlockedUntil.getTime() - now.getTime()) / 1000)
    );
    throw new UploadPolicyError(
      429,
      'UPLOAD_TEMPORARILY_BLOCKED',
      `Upload privileges are temporarily blocked due to abnormal activity. Try again in ${retryAfterSeconds}s.`,
      retryAfterSeconds
    );
  }
}

export async function recordUploadStrike(
  customerId: string,
  _reason: 'RATE_LIMIT_EXCEEDED' | 'INVALID_IMAGE' | 'ORPHAN_EXPIRED',
  now: Date = new Date()
): Promise<{ blocked: boolean; blockedUntil: Date | null; strikes: number }> {
  const cfg = getUploadPolicyConfig();
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      uploadStrikes: true,
      uploadStrikeWindowStart: true,
      uploadBlockedUntil: true,
    },
  });

  if (!customer) {
    return { blocked: false, blockedUntil: null, strikes: 0 };
  }

  const windowExpired =
    !customer.uploadStrikeWindowStart ||
    now.getTime() - customer.uploadStrikeWindowStart.getTime() > cfg.strikeWindowMs;

  const nextStrikes = windowExpired ? 1 : customer.uploadStrikes + 1;
  const nextWindowStart = windowExpired ? now : customer.uploadStrikeWindowStart;

  if (nextStrikes >= cfg.strikeLimit) {
    const blockedUntil = new Date(now.getTime() + cfg.banDurationMs);
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        uploadStrikes: 0,
        uploadStrikeWindowStart: null,
        uploadBlockedUntil: blockedUntil,
      },
    });
    return { blocked: true, blockedUntil, strikes: nextStrikes };
  }

  await prisma.customer.update({
    where: { id: customerId },
    data: {
      uploadStrikes: nextStrikes,
      uploadStrikeWindowStart: nextWindowStart,
    },
  });
  return { blocked: false, blockedUntil: customer.uploadBlockedUntil, strikes: nextStrikes };
}

export async function assertShortTermUploadCap(
  customerId: string,
  now: Date = new Date()
): Promise<void> {
  const cfg = getUploadPolicyConfig();
  const windowStart = new Date(now.getTime() - cfg.shortCapWindowMs);

  const agg = await prisma.chatMediaAsset.aggregate({
    where: {
      customerId,
      createdAt: { gte: windowStart },
    },
    _count: { id: true },
    _sum: { totalBytes: true },
  });

  const recentCount = agg._count.id ?? 0;
  const recentBytes = agg._sum.totalBytes ?? 0;

  if (recentCount >= cfg.shortCapCount || recentBytes >= cfg.shortCapBytes) {
    const retryAfterSeconds = Math.max(60, Math.ceil(cfg.shortCapWindowMs / 1000));
    throw new UploadPolicyError(
      429,
      'UPLOAD_SHORT_CAP_EXCEEDED',
      'Short-term upload quota reached. Please try again later.',
      retryAfterSeconds
    );
  }
}

async function deleteStoragePairSafely(storageKey: string, thumbnailKey: string): Promise<void> {
  const storage = getStorage();
  await Promise.allSettled([storage.delete(storageKey), storage.delete(thumbnailKey)]);
}

export async function enforceLongTermCapAndRegisterAsset(params: {
  customerId: string;
  roomId: string;
  storageKey: string;
  thumbnailKey: string;
  totalBytes: number;
  now?: Date;
}): Promise<void> {
  const { customerId, roomId, storageKey, thumbnailKey, totalBytes } = params;
  const now = params.now ?? new Date();
  const cfg = getUploadPolicyConfig();

  const activeAssets = await prisma.chatMediaAsset.findMany({
    where: {
      customerId,
      status: { in: ['PENDING', 'ATTACHED'] },
    },
    orderBy: { createdAt: 'asc' },
  });

  let currentBytes = activeAssets.reduce((sum, item) => sum + item.totalBytes, 0);
  let currentCount = activeAssets.length;

  const toPurge: typeof activeAssets = [];
  for (const asset of activeAssets) {
    if (
      currentBytes + totalBytes <= cfg.longCapBytes &&
      currentCount + 1 <= cfg.longCapCount
    ) {
      break;
    }
    toPurge.push(asset);
    currentBytes -= asset.totalBytes;
    currentCount -= 1;
  }

  for (const asset of toPurge) {
    await deleteStoragePairSafely(asset.storageKey, asset.thumbnailKey);
  }

  const expiresAt = new Date(now.getTime() + cfg.orphanTtlMs);
  const purgeIds = toPurge.map((a) => a.id);
  const messageIds = toPurge
    .map((a) => a.messageId)
    .filter((id): id is string => Boolean(id));

  await prisma.$transaction(async (tx) => {
    if (purgeIds.length > 0) {
      await tx.chatMediaAsset.updateMany({
        where: { id: { in: purgeIds } },
        data: {
          status: 'PURGED',
          purgedAt: now,
          expiresAt: null,
        },
      });
    }

    if (messageIds.length > 0) {
      await tx.chatMessage.updateMany({
        where: { id: { in: messageIds } },
        data: {
          attachmentKey: null,
          thumbnailKey: null,
          attachmentPurgedAt: now,
        },
      });
    }

    await tx.chatMediaAsset.create({
      data: {
        customerId,
        roomId,
        storageKey,
        thumbnailKey,
        totalBytes,
        status: 'PENDING',
        expiresAt,
        createdAt: now,
      },
    });
  });
}

export async function attachChatMediaAssetToMessage(params: {
  customerId: string;
  storageKey: string;
  messageId: string;
}): Promise<void> {
  const { customerId, storageKey, messageId } = params;
  const asset = await prisma.chatMediaAsset.findUnique({
    where: { storageKey },
  });

  if (!asset || asset.customerId !== customerId) {
    return;
  }

  if (asset.status === 'PURGED') {
    throw new UploadPolicyError(
      410,
      'ATTACHMENT_EXPIRED',
      'Uploaded attachment has expired or was purged. Please upload the image again.'
    );
  }

  if (asset.status === 'PENDING') {
    await prisma.chatMediaAsset.update({
      where: { id: asset.id },
      data: {
        status: 'ATTACHED',
        messageId,
        expiresAt: null,
      },
    });
  }
}

export async function purgeExpiredOrphans(now: Date = new Date()): Promise<number> {
  const expired = await prisma.chatMediaAsset.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { lt: now },
    },
    take: 100,
  });

  if (expired.length === 0) {
    return 0;
  }

  for (const asset of expired) {
    await deleteStoragePairSafely(asset.storageKey, asset.thumbnailKey);
  }

  await prisma.chatMediaAsset.updateMany({
    where: { id: { in: expired.map((a) => a.id) } },
    data: {
      status: 'PURGED',
      purgedAt: now,
      expiresAt: null,
    },
  });

  if (getUploadPolicyConfig().enforce) {
    for (const asset of expired) {
      await recordUploadStrike(asset.customerId, 'ORPHAN_EXPIRED', now);
    }
  }

  return expired.length;
}

export async function purgeExpiredFieldMediaOrphans(now: Date = new Date()): Promise<number> {
  const expired = await prisma.fieldMediaAsset.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { lt: now },
    },
    take: 100,
  });

  if (expired.length === 0) {
    return 0;
  }

  const storage = getStorage();
  for (const asset of expired) {
    try {
      const exists = await storage.exists(asset.storageKey);
      if (exists) {
        await storage.delete(asset.storageKey);
      }
    } catch (err) {
      uploadPolicyLogger.warn('Failed to delete expired field media from storage', {
        storageKey: asset.storageKey,
        error: (err as Error).message,
      });
    }
  }

  await prisma.fieldMediaAsset.updateMany({
    where: { id: { in: expired.map((a) => a.id) } },
    data: {
      status: 'PURGED',
      purgedAt: now,
      expiresAt: null,
    },
  });

  return expired.length;
}

let orphanTimer: NodeJS.Timeout | null = null;

export function startOrphanCleanupScheduler(intervalMs: number = 5 * 60 * 1000): void {
  if (orphanTimer) return;
  orphanTimer = setInterval(() => {
    Promise.all([purgeExpiredOrphans(), purgeExpiredFieldMediaOrphans()])
      .then(([chatPurged, fieldPurged]) => {
        const total = chatPurged + fieldPurged;
        if (total > 0) {
          uploadPolicyLogger.info('Purged expired orphan assets', {
            chatPurged,
            fieldPurged,
            count: total,
          });
        }
      })
      .catch((err) => {
        const classified = classifyError(err);
        if (classified.kind === 'db_unreachable') {
          uploadPolicyLogger.warnOnce(
            classified.dedupeKey || 'upload-policy:db',
            SWEEP_ERROR_COOLDOWN_MS,
            'Orphan cleanup skipped (database unreachable)',
            { code: classified.code, detail: classified.message }
          );
          return;
        }
        uploadPolicyLogger.error(
          'Orphan cleanup failed',
          { code: classified.code, detail: classified.message },
          classified.shortStack
        );
      });
  }, intervalMs);
  orphanTimer.unref();
}

export function stopOrphanCleanupScheduler(): void {
  if (orphanTimer) {
    clearInterval(orphanTimer);
    orphanTimer = null;
  }
}
