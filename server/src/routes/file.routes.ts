import crypto from 'crypto';
import { Router, Response } from 'express';
import multer from 'multer';
import { ApiResponse, FileUploadResponse } from '@student-moving/shared';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { prisma } from '../db/prisma';
import { getStorage } from '../storage';
import { assertJobOwnership, JobMutationError } from '../services/job-mutation.service';

export const fileRouter = Router();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new JobMutationError(400, 'VALIDATION_ERROR', `Unsupported file type: ${file.mimetype}`));
      return;
    }
    cb(null, true);
  },
});

function extFromMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

// POST /api/files/upload
fileRouter.post(
  '/upload',
  authenticateToken,
  requireRoles('staff', 'coordinator'),
  (req: AuthenticatedRequest, res: Response, next) => {
    upload.single('file')(req, res, (err) => {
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
  async (req: AuthenticatedRequest, res: Response<ApiResponse<FileUploadResponse>>) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Multipart file field "file" is required' },
        });
        return;
      }

      const jobId = typeof req.body?.jobId === 'string' ? req.body.jobId.trim() : '';
      const category = req.body?.category === 'signature' ? 'signatures' : 'evidences';

      if (!jobId) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'jobId is required for file upload' },
        });
        return;
      }

      const job = await prisma.job.findUnique({
        where: { id: jobId },
        include: { assignments: { select: { staffId: true } } },
      });
      if (!job) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: `Job ${jobId} not found` },
        });
        return;
      }
      assertJobOwnership(job, req.user!);

      const storageKey = `${category}/${jobId}/${crypto.randomUUID()}.${extFromMime(file.mimetype)}`;
      await getStorage().put(storageKey, file.buffer, file.mimetype);

      const ttlHoursRaw = Number(process.env.FIELD_MEDIA_ORPHAN_TTL_HOURS ?? 72);
      const ttlHours = Number.isFinite(ttlHoursRaw) && ttlHoursRaw > 0 ? ttlHoursRaw : 72;
      const expiresAt = new Date(Date.now() + ttlHours * 3600_000);
      await prisma.fieldMediaAsset.create({
        data: {
          jobId,
          uploadedByStaffId: req.user!.id,
          storageKey,
          category,
          mimeType: file.mimetype,
          fileSize: BigInt(file.size),
          status: 'PENDING',
          expiresAt,
        },
      });

      res.status(201).json({
        success: true,
        data: {
          storageKey,
          mimeType: file.mimetype,
          fileSize: file.size,
        },
      });
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      res.status(500).json({
        success: false,
        error: { code: 'UPLOAD_FAILED', message: (error as Error).message },
      });
    }
  }
);

// GET /api/files/*
fileRouter.get(
  '/*',
  authenticateToken,
  requireRoles('staff', 'coordinator', 'customer'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawKey = (req.params as Record<string, string>)[0] || '';
      const storageKey = rawKey.replace(/^\/+/, '');
      if (!storageKey || storageKey.includes('..')) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid storageKey' },
        });
        return;
      }

      // Internal-only avatars: staff and coordinator may read; customers are strictly forbidden
      if (storageKey.startsWith('avatars/')) {
        if (req.user!.role === 'customer') {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập ảnh đại diện nội bộ.' },
          });
          return;
        }
        const avatarParts = storageKey.split('/');
        if (avatarParts.length !== 3 || !avatarParts[1] || !avatarParts[2]) {
          res.status(400).json({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Invalid avatar storageKey' },
          });
          return;
        }

        const storage = getStorage();
        const exists = await storage.exists(storageKey);
        if (!exists) {
          res.status(404).json({
            success: false,
            error: { code: 'NOT_FOUND', message: `File ${storageKey} not found` },
          });
          return;
        }

        let avatarMime = 'image/webp';
        if (storageKey.endsWith('.png')) avatarMime = 'image/png';
        else if (storageKey.endsWith('.jpg') || storageKey.endsWith('.jpeg')) avatarMime = 'image/jpeg';

        const buffer = await storage.get(storageKey);
        res.setHeader('Content-Type', avatarMime);
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.send(buffer);
        return;
      }

      const evidence = await prisma.evidence.findFirst({
        where: { storageKey },
        include: {
          job: {
            include: {
              booking: true,
              assignments: { select: { staffId: true } },
            },
          },
        },
      });
      const signature = !evidence
        ? await prisma.signature.findFirst({
            where: { storageKey },
            include: {
              receipt: {
                include: {
                  job: {
                    include: {
                      booking: true,
                      assignments: { select: { staffId: true } },
                    },
                  },
                },
              },
            },
          })
        : null;

      const job = evidence?.job ?? signature?.receipt?.job ?? null;
      let mimeType = evidence?.mimeType ?? signature?.mimeType ?? 'application/octet-stream';

      const chatMessage =
        !evidence && !signature && storageKey.startsWith('evidences/chat/')
          ? await prisma.chatMessage.findFirst({
              where: {
                OR: [{ attachmentKey: storageKey }, { thumbnailKey: storageKey }],
              },
              select: { roomId: true, attachmentMime: true },
            })
          : null;

      if (chatMessage?.attachmentMime) {
        mimeType = chatMessage.attachmentMime;
      }

      if (req.user!.role !== 'coordinator') {
        if (storageKey.startsWith('evidences/chat/')) {
          const parts = storageKey.split('/');
          const roomId = chatMessage?.roomId ?? (parts.length >= 3 ? parts[2] : null);
          const membership = roomId
            ? await prisma.roomMembership.findFirst({
                where: {
                  roomId,
                  memberId: req.user!.id,
                  status: 'ACTIVE',
                },
              })
            : null;
          if (!membership) {
            res.status(403).json({
              success: false,
              error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập tệp này.' },
            });
            return;
          }
        } else if (!job) {
          // Allow staff access to their own pre-uploaded key scoped by jobId prefix
          const parts = storageKey.split('/');
          const inferredJobId = parts.length >= 2 ? parts[1] : null;
          if (req.user!.role === 'staff' && inferredJobId) {
            const preUploadJob = await prisma.job.findUnique({
              where: { id: inferredJobId },
              include: { assignments: { select: { staffId: true } } },
            });
            const isAssignedPreUpload =
              preUploadJob &&
              (preUploadJob.assignments.length > 0
                ? preUploadJob.assignments.some((a) => a.staffId === req.user!.id)
                : preUploadJob.assignedStaffId === req.user!.id);
            if (!isAssignedPreUpload) {
              res.status(403).json({
                success: false,
                error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập tệp này.' },
              });
              return;
            }
          } else {
            res.status(403).json({
              success: false,
              error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập tệp này.' },
            });
            return;
          }
        } else if (
          req.user!.role === 'staff' &&
          !(job.assignments.length > 0
            ? job.assignments.some((a) => a.staffId === req.user!.id)
            : job.assignedStaffId === req.user!.id)
        ) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập tệp này.' },
          });
          return;
        } else if (req.user!.role === 'customer' && job.booking.customerId !== req.user!.id) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập tệp này.' },
          });
          return;
        }
      }

      if (mimeType === 'application/octet-stream') {
        if (storageKey.endsWith('.png')) mimeType = 'image/png';
        else if (storageKey.endsWith('.webp')) mimeType = 'image/webp';
        else if (storageKey.endsWith('.jpg') || storageKey.endsWith('.jpeg')) mimeType = 'image/jpeg';
      }

      const storage = getStorage();
      const exists = await storage.exists(storageKey);
      if (!exists) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: `File ${storageKey} not found` },
        });
        return;
      }

      const buffer = await storage.get(storageKey);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'FILE_READ_FAILED', message: (error as Error).message },
      });
    }
  }
);
