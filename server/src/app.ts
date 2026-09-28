import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { apiRouter } from './routes';
import { healthRouter } from './routes/health.routes';
import { errorHandler } from './middlewares/errorHandler';
import { ENV } from './config/env';

export function createApp(): Express {
  const app = express();

  // Middlewares
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Static uploads directory
  app.use('/uploads', express.static(ENV.STORAGE_PATH));

  // Health check directly at root /health and /api/health
  app.use('/health', healthRouter);

  // API router (supporting both /api and /api/v1 per API.md)
  app.use('/api', apiRouter);
  app.use('/api/v1', apiRouter);

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Endpoint ${req.method} ${req.originalUrl} not found`,
      },
    });
  });

  // Global Error Handler
  app.use(errorHandler);

  return app;
}
