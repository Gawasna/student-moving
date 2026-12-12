import crypto from 'crypto';
import { Router, Response } from 'express';
import multer from 'multer';
import {
  ApiResponse,
  ChatAttachmentUploadResponse,
  ChatMessageDTO,
  ChatReadReceiptEvent,
  ChatRoomDTO,
  CoordinatorAssignmentDTO,
  CoordinatorInboxContactDTO,
  CoordinatorQueueItemDTO,
  CreateDirectRoomRequest,
} from '@student-moving/shared';
import { processChatImage } from '../services/chat-media.service';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { logClassifiedError, sendRouteError } from '../middlewares/errorHandler';
import { customerUploadPolicyPreCheck } from '../middlewares/upload-policy.middleware';
import {
  enforceLongTermCapAndRegisterAsset,
  getUploadPolicyConfig,
  recordUploadStrike,
  UploadPolicyError,
} from '../services/upload-policy.service';
import {
  getActiveMembershipForActor,
  getOrCreateCustomerRoom,
  getOrCreateDirectRoom,
  listCoordinatorInboxContacts,
  listInternalInboxContacts,
  listRoomMessages,
  listRoomsForActor,
  markRoomAsRead,
  sendRoomMessage,
} from '../services/chat.service';
import { getStorage } from '../storage';
import {
  claimRoom,
  listPendingQueue,
  releaseRoom,
} from '../services/coordinator-queue.service';
import { JobMutationError } from '../services/job-mutation.service';

export const chatRouter = Router();

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;

const chatUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHAT_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(new JobMutationError(400, 'VALIDATION_ERROR', `Unsupported file type: ${file.mimetype}`));
      return;
    }
    cb(null, true);
  },
});

chatRouter.use(authenticateToken);

function handleChatError(res: Response, error: unknown, fallbackCode: string): void {
  if (error instanceof UploadPolicyError) {
    logClassifiedError(res.req, res, error, error.statusCode);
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
  if (error instanceof JobMutationError) {
    logClassifiedError(res.req, res, error, error.statusCode);
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  sendRouteError(res.req, res, error, fallbackCode);
}

// GET /api/chat/rooms/me (Customer gets/creates their single room)
chatRouter.get(
  '/rooms/me',
  requireRoles('customer'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatRoomDTO>>) => {
    try {
      const room = await getOrCreateCustomerRoom(req.user!.id);
      res.json({ success: true, data: room });
    } catch (error) {
      handleChatError(res, error, 'GET_CUSTOMER_ROOM_FAILED');
    }
  }
);

// GET /api/chat/rooms (List active rooms for current actor)
chatRouter.get(
  '/rooms',
  requireRoles('customer', 'staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatRoomDTO[]>>) => {
    try {
      const rooms = await listRoomsForActor(req.user!);
      res.json({ success: true, data: rooms });
    } catch (error) {
      handleChatError(res, error, 'LIST_ROOMS_FAILED');
    }
  }
);

// GET /api/chat/rooms/:roomId/messages
chatRouter.get(
  '/rooms/:roomId/messages',
  requireRoles('customer', 'staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatMessageDTO[]>>) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const before = typeof req.query.before === 'string' && req.query.before.trim()
        ? req.query.before.trim()
        : undefined;
      const page = await listRoomMessages(req.params.roomId, req.user!, limit, before);
      res.json({
        success: true,
        data: page.items,
        meta: {
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
        },
      });
    } catch (error) {
      handleChatError(res, error, 'LIST_MESSAGES_FAILED');
    }
  }
);

// POST /api/chat/rooms/:roomId/messages
chatRouter.post(
  '/rooms/:roomId/messages',
  requireRoles('customer', 'staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatMessageDTO>>) => {
    try {
      const message = await sendRoomMessage(req.params.roomId, req.user!, req.body);
      res.status(201).json({ success: true, data: message });
    } catch (error) {
      handleChatError(res, error, 'SEND_MESSAGE_FAILED');
    }
  }
);

// POST /api/chat/rooms/:roomId/attachments
chatRouter.post(
  '/rooms/:roomId/attachments',
  requireRoles('customer', 'staff', 'coordinator'),
  customerUploadPolicyPreCheck,
  (req: AuthenticatedRequest, res: Response, next) => {
    chatUpload.single('file')(req, res, (err) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof JobMutationError) {
        res.status(err.statusCode).json({
          success: false,
          error: { code: err.code, message: err.message },
        });
        return;
      }
      res.status(400).json({
        success: false,
        error: { code: 'UPLOAD_ERROR', message: (err as Error).message },
      });
    });
  },
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<ChatAttachmentUploadResponse>>
  ) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Multipart file field "file" is required' },
        });
        return;
      }

      const roomId = req.params.roomId;
      await getActiveMembershipForActor(roomId, req.user!);

      let processed;
      try {
        processed = await processChatImage(file.buffer);
      } catch (err) {
        if (
          req.user?.role === 'customer' &&
          getUploadPolicyConfig().enforce &&
          err instanceof JobMutationError &&
          (err.code === 'INVALID_IMAGE_FILE' || err.code === 'IMAGE_DIMENSIONS_EXCEEDED')
        ) {
          await recordUploadStrike(req.user.id, 'INVALID_IMAGE');
        }
        throw err;
      }
      const mediaId = crypto.randomUUID();
      const thumbKey = `evidences/chat/${roomId}/thumb/${mediaId}.webp`;
      const fullKey = `evidences/chat/${roomId}/full/${mediaId}.webp`;

      const storage = getStorage();
      await Promise.all([
        storage.put(thumbKey, processed.thumbBuffer, processed.mimeType),
        storage.put(fullKey, processed.fullBuffer, processed.mimeType),
      ]);

      if (req.user?.role === 'customer' && getUploadPolicyConfig().enforce) {
        await enforceLongTermCapAndRegisterAsset({
          customerId: req.user.id,
          roomId,
          storageKey: fullKey,
          thumbnailKey: thumbKey,
          totalBytes: processed.fullSize + processed.thumbSize,
        });
      }

      res.status(201).json({
        success: true,
        data: {
          storageKey: fullKey,
          thumbnailKey: thumbKey,
          mimeType: processed.mimeType,
          fileSize: processed.fullSize,
          thumbnailSize: processed.thumbSize,
          width: processed.width,
          height: processed.height,
        },
      });
    } catch (error) {
      handleChatError(res, error, 'CHAT_UPLOAD_FAILED');
    }
  }
);

// POST /api/chat/rooms/:roomId/read
chatRouter.post(
  '/rooms/:roomId/read',
  requireRoles('customer', 'staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatReadReceiptEvent>>) => {
    try {
      const receipt = await markRoomAsRead(req.params.roomId, req.user!);
      res.json({ success: true, data: receipt });
    } catch (error) {
      handleChatError(res, error, 'MARK_READ_FAILED');
    }
  }
);

// GET /api/chat/coordinator/queue
chatRouter.get(
  '/coordinator/queue',
  requireRoles('coordinator'),
  async (_req: AuthenticatedRequest, res: Response<ApiResponse<CoordinatorQueueItemDTO[]>>) => {
    try {
      const queue = await listPendingQueue();
      res.json({ success: true, data: queue });
    } catch (error) {
      handleChatError(res, error, 'FETCH_QUEUE_FAILED');
    }
  }
);

// POST /api/chat/rooms/:roomId/claim
chatRouter.post(
  '/rooms/:roomId/claim',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<CoordinatorAssignmentDTO>>) => {
    try {
      const assignment = await claimRoom(req.params.roomId, req.user!.id);
      res.json({ success: true, data: assignment });
    } catch (error) {
      handleChatError(res, error, 'CLAIM_ROOM_FAILED');
    }
  }
);

// POST /api/chat/rooms/:roomId/release
chatRouter.post(
  '/rooms/:roomId/release',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ released: boolean }>>) => {
    try {
      const result = await releaseRoom(req.params.roomId, req.user!.id);
      res.json({ success: true, data: result });
    } catch (error) {
      handleChatError(res, error, 'RELEASE_ROOM_FAILED');
    }
  }
);

// GET /api/chat/coordinator/inbox
chatRouter.get(
  '/coordinator/inbox',
  requireRoles('coordinator'),
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<CoordinatorInboxContactDTO[]>>
  ) => {
    try {
      const contacts = await listCoordinatorInboxContacts(req.user!.id);
      res.json({ success: true, data: contacts });
    } catch (error) {
      handleChatError(res, error, 'FETCH_INBOX_FAILED');
    }
  }
);

// GET /api/chat/staff/contacts (List internal colleagues for staff/coordinator)
chatRouter.get(
  '/staff/contacts',
  requireRoles('staff', 'coordinator'),
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<CoordinatorInboxContactDTO[]>>
  ) => {
    try {
      const contacts = await listInternalInboxContacts(req.user!.id);
      res.json({ success: true, data: contacts });
    } catch (error) {
      handleChatError(res, error, 'FETCH_STAFF_CONTACTS_FAILED');
    }
  }
);

// POST /api/chat/rooms/direct
chatRouter.post(
  '/rooms/direct',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ChatRoomDTO>>) => {
    try {
      const body = req.body as Partial<CreateDirectRoomRequest>;
      if (!body.targetStaffId || typeof body.targetStaffId !== 'string') {
        throw new JobMutationError(400, 'VALIDATION_ERROR', 'targetStaffId là bắt buộc.');
      }
      const room = await getOrCreateDirectRoom(req.user!, body.targetStaffId);
      res.json({ success: true, data: room });
    } catch (error) {
      handleChatError(res, error, 'OPEN_DIRECT_ROOM_FAILED');
    }
  }
);
