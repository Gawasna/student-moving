import express, { Request, Response, Router } from 'express';
import { verifyJwt } from '@student-moving/shared';
import { ENV } from '../config/env';
import { authenticateToken, requireRoles } from '../middlewares/auth.middleware';
import { isSessionActive } from '../services/auth-session.service';
import { getPresenceStatistics } from '../services/presence.service';
import { realtimeHub } from '../realtime/socket';

export const presenceRouter = Router();

/**
 * GET /api/v1/presence/stats
 * Realtime Online / Away / Offline statistics across all 3 actors (Coordinator-only).
 */
presenceRouter.get(
  '/stats',
  authenticateToken,
  requireRoles('coordinator'),
  async (_req: Request, res: Response) => {
    try {
      const stats = await getPresenceStatistics();
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: (error as Error).message },
      });
    }
  }
);

function extractTokenForLeave(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  if (req.body && typeof req.body === 'object' && typeof (req.body as { token?: unknown }).token === 'string') {
    return ((req.body as { token: string }).token).trim();
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body) as { token?: string };
      if (typeof parsed.token === 'string') return parsed.token.trim();
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * POST /api/v1/presence/leave
 * Accepts navigator.sendBeacon (text/plain or application/json) or standard Bearer POST
 * when user closes/leaves the web app.
 */
presenceRouter.post(
  '/leave',
  express.text({ type: ['text/plain', 'application/json'], limit: '8kb' }),
  async (req: Request, res: Response) => {
    const token = extractTokenForLeave(req);
    if (!token) {
      res.status(401).json({
        success: false,
        error: { code: 'AUTH_REQUIRED', message: 'Thiếu mã xác thực để ghi nhận rời ứng dụng.' },
      });
      return;
    }

    let userId: string | null = null;
    if (token.startsWith('mock-jwt-customer-')) {
      userId = token.replace('mock-jwt-customer-', '');
    } else if (token.startsWith('mock-jwt-staff-')) {
      userId = token.replace('mock-jwt-staff-', '');
    } else if (token.startsWith('mock-jwt-coordinator-')) {
      userId = token.replace('mock-jwt-coordinator-', '');
    } else if (token.split('.').length === 3) {
      const payload = await verifyJwt(token, ENV.AUTH_SECRET).catch(() => null);
      if (payload?.sub) {
        if (!payload.sid || (await isSessionActive(payload.sid))) {
          userId = payload.sub;
        }
      }
    }

    if (!userId) {
      res.status(401).json({
        success: false,
        error: { code: 'AUTH_INVALID', message: 'Mã xác thực không hợp lệ.' },
      });
      return;
    }

    realtimeHub.markUserLeaving(userId);
    res.json({ success: true, data: { recorded: true } });
  }
);
