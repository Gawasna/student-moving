import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../utils/logger';

const apiLogger = createLogger('API');
const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const path = req.originalUrl || req.url;
  if (path.startsWith('/health') || path.startsWith('/api/health')) {
    next();
    return;
  }

  const startMs = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - startMs;
    const status = res.statusCode;
    const isMutation = MUTATION_METHODS.has(req.method);
    const isError = status >= 400;

    if (!isMutation && !isError) {
      return;
    }

    if (res.locals.errorLogged && status >= 400) {
      return;
    }

    const userId = (req as Request & { user?: { userId?: string } }).user?.userId;
    const context = {
      status,
      durationMs,
      ...(userId ? { userId } : {}),
    };

    if (status >= 500) {
      apiLogger.error(`${req.method} ${path}`, context);
    } else if (status >= 400) {
      apiLogger.warn(`${req.method} ${path}`, context);
    } else {
      apiLogger.info(`${req.method} ${path}`, context);
    }
  });

  next();
}
