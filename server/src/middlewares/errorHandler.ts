import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '@student-moving/shared';
import { classifyError, ClassifiedError } from '../utils/error-classifier';
import { createLogger } from '../utils/logger';

const apiLogger = createLogger('API');
const DB_ERROR_COOLDOWN_MS = 60_000;

export function logClassifiedError(
  req: Request,
  res: Response,
  err: unknown,
  overrideStatus?: number
): ClassifiedError {
  const classified = classifyError(err);
  const status = overrideStatus ?? classified.statusCode;
  const path = req.originalUrl || req.url;
  const userId = (req as Request & { user?: { userId?: string } }).user?.userId;

  res.locals.errorLogged = true;

  if (classified.kind === 'db_unreachable') {
    apiLogger.warnOnce(
      classified.dedupeKey || 'api:db-unreachable',
      DB_ERROR_COOLDOWN_MS,
      `${req.method} ${path} failed (database unreachable)`,
      {
        status,
        code: classified.code,
        detail: classified.message,
      }
    );
  } else if (status < 500) {
    apiLogger.warn(`${req.method} ${path}`, {
      status,
      code: classified.code,
      detail: classified.message,
      ...(userId ? { userId } : {}),
    });
  } else {
    apiLogger.error(
      `${req.method} ${path}`,
      {
        status,
        code: classified.code,
        detail: classified.message,
        ...(userId ? { userId } : {}),
      },
      classified.shortStack
    );
  }

  return classified;
}

export function sendRouteError(
  req: Request,
  res: Response<ApiResponse<never>>,
  err: unknown,
  fallbackCode: string,
  fallbackMessage?: string
): void {
  const classified = logClassifiedError(req, res, err);
  const isUnexpected = classified.kind === 'unexpected';
  const status = classified.kind === 'db_unreachable' ? 503 : classified.statusCode;

  res.status(status).json({
    success: false,
    error: {
      code: isUnexpected ? fallbackCode : classified.code,
      message: isUnexpected && fallbackMessage ? fallbackMessage : classified.message,
    },
  });
}

export function errorHandler(
  err: Error & { status?: number; code?: string },
  req: Request,
  res: Response<ApiResponse<never>>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const classified = logClassifiedError(req, res, err);

  res.status(classified.statusCode).json({
    success: false,
    error: {
      code: classified.code,
      message: classified.message,
      details: process.env.NODE_ENV === 'development' ? classified.shortStack : undefined,
    },
  });
}
