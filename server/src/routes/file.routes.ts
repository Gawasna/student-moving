import { Router, Request, Response } from 'express';
import { ApiResponse } from '@student-moving/shared';
import path from 'path';
import fs from 'fs';
import { ENV } from '../config/env';

export const fileRouter = Router();

// Ensure upload directory exists
if (!fs.existsSync(ENV.STORAGE_PATH)) {
  fs.mkdirSync(ENV.STORAGE_PATH, { recursive: true });
}

// POST /api/files/upload
fileRouter.post('/upload', async (req: Request, res: Response<ApiResponse<{ storageKey: string; url: string }>>) => {
  // Skeleton file upload handler
  const sampleKey = `evidences/upload-${Date.now()}.jpg`;
  res.json({
    success: true,
    data: {
      storageKey: sampleKey,
      url: `/uploads/${sampleKey}`,
    },
  });
});
