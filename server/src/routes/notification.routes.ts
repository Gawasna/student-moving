import { Router, Response } from 'express';
import {
  ApiResponse,
  NotificationDTO,
  NotificationListResponse,
  PushPlatform,
} from '@student-moving/shared';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import {
  listNotificationsForActor,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  registerPushTokenForActor,
  unregisterPushTokenForActor,
} from '../services/notification.service';
import { ENV } from '../config/env';

export const notificationRouter = Router();

notificationRouter.use(authenticateToken);
notificationRouter.use(requireRoles('customer', 'staff', 'coordinator'));

// GET /api/notifications
notificationRouter.get(
  '/',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<NotificationListResponse>>) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 30;
      const data = await listNotificationsForActor(req.user!, limit);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'FETCH_NOTIFICATIONS_FAILED', message: (error as Error).message },
      });
    }
  }
);

// PATCH /api/notifications/:id/read
notificationRouter.patch(
  '/:id/read',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<NotificationDTO>>) => {
    try {
      const updated = await markNotificationAsRead(req.params.id, req.user!);
      if (!updated) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Notification not found' },
        });
        return;
      }
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'MARK_READ_FAILED', message: (error as Error).message },
      });
    }
  }
);

// POST /api/notifications/read-all
notificationRouter.post(
  '/read-all',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ updated: number }>>) => {
    try {
      const updated = await markAllNotificationsAsRead(req.user!);
      res.json({ success: true, data: { updated } });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'MARK_ALL_READ_FAILED', message: (error as Error).message },
      });
    }
  }
);

// GET /api/notifications/vapid-public-key
notificationRouter.get(
  '/vapid-public-key',
  (_req: AuthenticatedRequest, res: Response<ApiResponse<{ publicKey: string | null }>>) => {
    res.json({
      success: true,
      data: { publicKey: ENV.VAPID_PUBLIC_KEY || null },
    });
  }
);

// POST /api/notifications/push-tokens
notificationRouter.post(
  '/push-tokens',
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<{ id: string; platform: PushPlatform }>>
  ) => {
    try {
      const result = await registerPushTokenForActor(req.user!, req.body);
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: { code: 'REGISTER_TOKEN_FAILED', message: (error as Error).message },
      });
    }
  }
);

// DELETE /api/notifications/push-tokens
notificationRouter.delete(
  '/push-tokens',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ deactivated: number }>>) => {
    try {
      const deactivated = await unregisterPushTokenForActor(req.user!, req.body);
      res.json({ success: true, data: { deactivated } });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: { code: 'UNREGISTER_TOKEN_FAILED', message: (error as Error).message },
      });
    }
  }
);
