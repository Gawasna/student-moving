import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from './auth.middleware';
import {
  acquireConcurrencySlot,
  assertNotUploadBanned,
  assertShortTermUploadCap,
  checkAndConsumeRateLimit,
  getUploadPolicyConfig,
  UploadPolicyError,
} from '../services/upload-policy.service';

export async function customerUploadPolicyPreCheck(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const actor = req.user;
  if (!actor || actor.role !== 'customer' || !getUploadPolicyConfig().enforce) {
    next();
    return;
  }

  let releaseSlot: (() => void) | null = null;

  try {
    await assertNotUploadBanned(actor.id);
    await checkAndConsumeRateLimit(actor.id);
    await assertShortTermUploadCap(actor.id);
    releaseSlot = acquireConcurrencySlot(actor.id);

    const cleanup = () => {
      if (releaseSlot) {
        releaseSlot();
        releaseSlot = null;
      }
    };
    res.on('finish', cleanup);
    res.on('close', cleanup);

    next();
  } catch (error) {
    if (releaseSlot) {
      releaseSlot();
    }
    if (error instanceof UploadPolicyError) {
      if (error.retryAfterSeconds) {
        res.setHeader('Retry-After', String(error.retryAfterSeconds));
      }
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        },
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: { code: 'UPLOAD_POLICY_ERROR', message: (error as Error).message },
    });
  }
}
