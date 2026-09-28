import { Router, Request, Response } from 'express';
import { ApiResponse, HealthCheckResponse } from '@student-moving/shared';
import { checkDatabaseConnection } from '../db/prisma';
import { ENV } from '../config/env';
import { getStorage } from '../storage';

export const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response<ApiResponse<HealthCheckResponse>>) => {
  const isDbConnected = await checkDatabaseConnection();
  const storage = getStorage();
  const isStorageAvailable = await storage.checkHealth();

  const isDegraded = !isDbConnected || !isStorageAvailable;

  const data: HealthCheckResponse = {
    status: isDegraded ? 'degraded' : 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    application: 'healthy',
    database: isDbConnected ? 'connected' : 'disconnected',
    storage: isStorageAvailable ? 'available' : 'unavailable',
    version: '0.1.0',
    infrastructure: {
      storageDriver: ENV.STORAGE_DRIVER,
      storagePath: ENV.STORAGE_PATH,
      storageEndpoint: ENV.STORAGE_ENDPOINT || undefined,
    },
  };

  res.status(isDegraded ? 503 : 200).json({
    success: !isDegraded,
    data,
  });
});
