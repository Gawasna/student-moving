import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '@student-moving/shared';

export function errorHandler(
  err: Error & { status?: number; code?: string },
  req: Request,
  res: Response<ApiResponse<never>>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const statusCode = err.status || 500;
  const errorCode = err.code || 'INTERNAL_SERVER_ERROR';

  console.error(`[Error] ${req.method} ${req.url} ->`, err);

  res.status(statusCode).json({
    success: false,
    error: {
      code: errorCode,
      message: err.message || 'An unexpected error occurred',
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    },
  });
}
