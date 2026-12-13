import { Router, Response } from 'express';
import multer from 'multer';
import {
  ApiResponse,
  JobIncidentModel,
  StaffAttendanceLogDTO,
  StaffAttendanceSummaryDTO,
  StaffAvatarUpdateResponse,
  StaffDutyStatus,
  StaffDutyUpdatedEvent,
  StaffModel,
  StaffRole,
  StaffStatus,
  UpdateStaffDutyStatusRequest,
  hashPassword,
  isValidDisplayName,
  isValidPassword,
  isValidVietnamesePhone,
  normalizeVietnamesePhone,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { sendRouteError } from '../middlewares/errorHandler';
import { realtimeHub } from '../realtime/socket';
import { deleteStaffAvatar, updateStaffAvatar } from '../services/avatar.service';
import { JobMutationError, listStaffIncidents } from '../services/job-mutation.service';

export const staffRouter = Router();

staffRouter.use(authenticateToken);

const VALID_DUTY_STATUSES = new Set<string>(Object.values(StaffDutyStatus));
const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_AVATAR_MIME_TYPES.has(file.mimetype)) {
      cb(
        new JobMutationError(
          400,
          'VALIDATION_ERROR',
          `Định dạng ảnh đại diện không được hỗ trợ: ${file.mimetype}`
        )
      );
      return;
    }
    cb(null, true);
  },
});

const DEFAULT_ACTION_LABEL: Record<StaffDutyStatus, string> = {
  [StaffDutyStatus.OFF_DUTY]: 'Check-out kết thúc ca',
  [StaffDutyStatus.AVAILABLE]: 'Check-in Sẵn sàng nhận việc',
  [StaffDutyStatus.ON_DUTY]: 'Chuyển Đang làm việc',
  [StaffDutyStatus.BUSY]: 'Chuyển Đang bận',
  [StaffDutyStatus.ON_LEAVE]: 'Chuyển Nghỉ phép',
};

interface AttendanceLogRow {
  id: string;
  staffId: string;
  dutyStatus: string;
  action: string;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  createdAt: Date;
}

interface StaffDutyRow {
  id: string;
  displayName: string;
  phone: string;
  role: string;
  status: string;
  dutyStatus: StaffDutyStatus;
  lastCheckinAt: Date | null;
  lastCheckoutAt: Date | null;
}

// Local typed facade until `prisma generate` refreshes generated .d.ts after dev server restart
type PrismaWithAttendance = typeof prisma & {
  staffAttendanceLog: {
    findMany: (args: {
      where: { staffId: string; createdAt?: { gte: Date } };
      orderBy: { createdAt: 'desc' };
      take?: number;
    }) => Promise<AttendanceLogRow[]>;
    create: (args: {
      data: {
        staffId: string;
        dutyStatus: StaffDutyStatus;
        action: string;
        latitude: number | null;
        longitude: number | null;
        note: string | null;
      };
    }) => Promise<AttendanceLogRow>;
  };
};

function mapLogToDto(row: AttendanceLogRow): StaffAttendanceLogDTO {
  return {
    id: row.id,
    staffId: row.staffId,
    dutyStatus: row.dutyStatus as StaffDutyStatus,
    action: row.action,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    note: row.note ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function getStartOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

async function applyDutyStatusChange(
  staffId: string,
  payload: UpdateStaffDutyStatusRequest
): Promise<{ summary: StaffAttendanceSummaryDTO; event: StaffDutyUpdatedEvent }> {
  const { dutyStatus, action, latitude, longitude, note } = payload;
  const now = new Date();
  const isCheckingOut =
    dutyStatus === StaffDutyStatus.OFF_DUTY || dutyStatus === StaffDutyStatus.ON_LEAVE;

  const existing = (await prisma.staff.findUnique({
    where: { id: staffId },
  })) as unknown as StaffDutyRow | null;

  if (!existing) {
    throw new Error('STAFF_NOT_FOUND');
  }

  const nextCheckinAt = !isCheckingOut ? existing.lastCheckinAt ?? now : existing.lastCheckinAt;
  const nextCheckoutAt = isCheckingOut ? now : null;
  const actionLabel =
    typeof action === 'string' && action.trim()
      ? action.trim().slice(0, 120)
      : DEFAULT_ACTION_LABEL[dutyStatus];

  const lat = typeof latitude === 'number' && Number.isFinite(latitude) ? latitude : null;
  const lng = typeof longitude === 'number' && Number.isFinite(longitude) ? longitude : null;
  const trimmedNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null;

  const result = await prisma.$transaction(async (tx) => {
    const txTyped = tx as unknown as PrismaWithAttendance;

    const updatedStaff = (await tx.staff.update({
      where: { id: staffId },
      data: {
        dutyStatus,
        lastCheckinAt: nextCheckinAt,
        lastCheckoutAt: nextCheckoutAt,
      } as Record<string, unknown>,
    })) as unknown as StaffDutyRow;

    await txTyped.staffAttendanceLog.create({
      data: {
        staffId,
        dutyStatus,
        action: actionLabel,
        latitude: lat,
        longitude: lng,
        note: trimmedNote,
      },
    });

    const todayLogs = await txTyped.staffAttendanceLog.findMany({
      where: {
        staffId,
        createdAt: { gte: getStartOfToday() },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return { updatedStaff, todayLogs };
  });

  const event: StaffDutyUpdatedEvent = {
    staffId: result.updatedStaff.id,
    displayName: result.updatedStaff.displayName,
    dutyStatus: result.updatedStaff.dutyStatus,
    lastCheckinAt: result.updatedStaff.lastCheckinAt
      ? result.updatedStaff.lastCheckinAt.toISOString()
      : null,
    lastCheckoutAt: result.updatedStaff.lastCheckoutAt
      ? result.updatedStaff.lastCheckoutAt.toISOString()
      : null,
    updatedAt: now.toISOString(),
  };

  realtimeHub.emitToCoordinators('staff:duty_updated', event);

  return {
    summary: {
      staffId: result.updatedStaff.id,
      dutyStatus: result.updatedStaff.dutyStatus,
      lastCheckinAt: event.lastCheckinAt,
      lastCheckoutAt: event.lastCheckoutAt,
      logs: result.todayLogs.map(mapLogToDto),
    },
    event,
  };
}

// GET /api/staff/attendance/me
staffRouter.get(
  '/attendance/me',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffAttendanceSummaryDTO>>) => {
    try {
      const staffId = req.user!.id;
      const db = prisma as unknown as PrismaWithAttendance;

      const [staffRow, todayLogs] = await Promise.all([
        prisma.staff.findUnique({ where: { id: staffId } }) as Promise<StaffDutyRow | null>,
        db.staffAttendanceLog.findMany({
          where: {
            staffId,
            createdAt: { gte: getStartOfToday() },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      if (!staffRow) {
        res.status(404).json({
          success: false,
          error: { code: 'STAFF_NOT_FOUND', message: 'Không tìm thấy hồ sơ nhân sự.' },
        });
        return;
      }

      res.json({
        success: true,
        data: {
          staffId: staffRow.id,
          dutyStatus: staffRow.dutyStatus ?? StaffDutyStatus.OFF_DUTY,
          lastCheckinAt: staffRow.lastCheckinAt ? staffRow.lastCheckinAt.toISOString() : null,
          lastCheckoutAt: staffRow.lastCheckoutAt ? staffRow.lastCheckoutAt.toISOString() : null,
          logs: todayLogs.map(mapLogToDto),
        },
      });
    } catch (error) {
      sendRouteError(req, res, error, 'FETCH_ATTENDANCE_FAILED');
    }
  }
);

// PATCH /api/staff/attendance/me
staffRouter.patch(
  '/attendance/me',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffAttendanceSummaryDTO>>) => {
    try {
      const body = req.body as Partial<UpdateStaffDutyStatusRequest>;
      if (!body.dutyStatus || !VALID_DUTY_STATUSES.has(body.dutyStatus)) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Trạng thái ca trực (dutyStatus) không hợp lệ.' },
        });
        return;
      }

      const { summary } = await applyDutyStatusChange(
        req.user!.id,
        body as UpdateStaffDutyStatusRequest
      );
      res.json({ success: true, data: summary });
    } catch (error) {
      if ((error as Error).message === 'STAFF_NOT_FOUND') {
        res.status(404).json({
          success: false,
          error: { code: 'STAFF_NOT_FOUND', message: 'Không tìm thấy hồ sơ nhân sự.' },
        });
        return;
      }
      sendRouteError(req, res, error, 'UPDATE_ATTENDANCE_FAILED');
    }
  }
);

// GET /api/staff/duty-statuses (Coordinator overview)
staffRouter.get(
  '/duty-statuses',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffDutyUpdatedEvent[]>>) => {
    try {
      const rows = (await prisma.staff.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { displayName: 'asc' },
      })) as unknown as StaffDutyRow[];

      res.json({
        success: true,
        data: rows.map((row) => ({
          staffId: row.id,
          displayName: row.displayName,
          dutyStatus: row.dutyStatus ?? StaffDutyStatus.OFF_DUTY,
          lastCheckinAt: row.lastCheckinAt ? row.lastCheckinAt.toISOString() : null,
          lastCheckoutAt: row.lastCheckoutAt ? row.lastCheckoutAt.toISOString() : null,
          updatedAt: new Date().toISOString(),
        })),
      });
    } catch (error) {
      sendRouteError(req, res, error, 'FETCH_STAFF_DUTY_STATUSES_FAILED');
    }
  }
);

// PATCH /api/staff/:id/duty-status (Coordinator override)
staffRouter.patch(
  '/:id/duty-status',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffAttendanceSummaryDTO>>) => {
    try {
      const body = req.body as Partial<UpdateStaffDutyStatusRequest>;
      if (!body.dutyStatus || !VALID_DUTY_STATUSES.has(body.dutyStatus)) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Trạng thái ca trực (dutyStatus) không hợp lệ.' },
        });
        return;
      }

      const { summary } = await applyDutyStatusChange(
        req.params.id,
        body as UpdateStaffDutyStatusRequest
      );
      res.json({ success: true, data: summary });
    } catch (error) {
      if ((error as Error).message === 'STAFF_NOT_FOUND') {
        res.status(404).json({
          success: false,
          error: { code: 'STAFF_NOT_FOUND', message: 'Không tìm thấy nhân sự.' },
        });
        return;
      }
      sendRouteError(req, res, error, 'UPDATE_STAFF_DUTY_STATUS_FAILED');
    }
  }
);

// PUT /api/staff/me/avatar
staffRouter.put(
  '/me/avatar',
  requireRoles('staff', 'coordinator'),
  (req: AuthenticatedRequest, res: Response, next) => {
    avatarUpload.single('file')(req, res, (err) => {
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
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          success: false,
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'Kích thước ảnh đại diện tối đa 5MB.',
          },
        });
        return;
      }
      res.status(400).json({
        success: false,
        error: { code: 'UPLOAD_ERROR', message: (err as Error).message },
      });
    });
  },
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffAvatarUpdateResponse>>) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Thiếu tệp ảnh "file" để tải lên.' },
        });
        return;
      }

      const data = await updateStaffAvatar(req.user!.id, file.buffer);
      res.json({ success: true, data });
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      sendRouteError(req, res, error, 'AVATAR_UPLOAD_FAILED');
    }
  }
);

// DELETE /api/staff/me/avatar
staffRouter.delete(
  '/me/avatar',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffAvatarUpdateResponse>>) => {
    try {
      const data = await deleteStaffAvatar(req.user!.id);
      res.json({ success: true, data });
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      sendRouteError(req, res, error, 'AVATAR_DELETE_FAILED');
    }
  }
);

// POST /api/staff — Coordinator creates a new Staff account with temporary password
staffRouter.post(
  '/',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffModel>>) => {
    const { phone, displayName, initialPassword } = req.body ?? {};
    const normalizedPhone = normalizeVietnamesePhone(String(phone || ''));
    const trimmedName = String(displayName || '').trim();
    const rawPassword = String(initialPassword || '');

    if (!isValidVietnamesePhone(normalizedPhone)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Số điện thoại nhân viên không hợp lệ.',
        },
      });
      return;
    }

    if (!isValidDisplayName(trimmedName)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Tên hiển thị nhân viên không hợp lệ (tối thiểu 2 ký tự).',
        },
      });
      return;
    }

    if (!isValidPassword(rawPassword)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Mật khẩu khởi tạo phải có ít nhất 6 ký tự.',
        },
      });
      return;
    }

    try {
      const existing = await prisma.staff.findUnique({ where: { phone: normalizedPhone } });
      if (existing) {
        res.status(409).json({
          success: false,
          error: {
            code: 'PHONE_ALREADY_EXISTS',
            message: 'Số điện thoại này đã được đăng ký cho tài khoản nhân sự khác.',
          },
        });
        return;
      }

      const passwordHash = await hashPassword(rawPassword);
      const created = await prisma.staff.create({
        data: {
          phone: normalizedPhone,
          displayName: trimmedName,
          passwordHash,
          role: StaffRole.STAFF,
          status: StaffStatus.ACTIVE,
          mustChangePassword: true,
        },
      });

      res.status(201).json({
        success: true,
        data: {
          id: created.id,
          phone: created.phone,
          displayName: created.displayName,
          role: created.role as StaffRole,
          status: created.status as StaffStatus,
          mustChangePassword: Boolean(created.mustChangePassword),
          avatarKey: created.avatarKey ?? null,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      sendRouteError(req, res, error, 'STAFF_CREATE_FAILED');
    }
  }
);

// GET /api/staff/incidents — Staff views incidents they reported or on their assigned jobs
staffRouter.get(
  '/incidents',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobIncidentModel[]>>) => {
    try {
      const data = await listStaffIncidents(req.user!.id);
      res.json({ success: true, data });
    } catch (error) {
      sendRouteError(req, res, error, 'FETCH_STAFF_INCIDENTS_FAILED');
    }
  }
);
