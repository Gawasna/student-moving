import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  AuthLoginResponse,
  isValidVietnamesePhone,
  normalizeVietnamesePhone,
  isValidDisplayName,
  isValidPassword,
  hashPassword,
  verifyPassword,
  verifyJwt,
} from '@student-moving/shared';
import { AuthActorType } from '@prisma/client';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { logClassifiedError, sendRouteError } from '../middlewares/errorHandler';
import { phoneBloomService } from '../services/phone-bloom.service';
import { createLogger } from '../utils/logger';

const authLogger = createLogger('Auth');
import {
  issueAuthSession,
  refreshAuthSession,
  revokeAllActorSessions,
  revokeSessionById,
  revokeSessionByRefreshToken,
  SessionAuthError,
} from '../services/auth-session.service';

export const authRouter = Router();

function getRequestSessionMeta(req: Request): { userAgent?: string; deviceId?: string } {
  const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
  const deviceId =
    typeof req.headers['x-device-id'] === 'string'
      ? req.headers['x-device-id']
      : typeof req.body?.deviceId === 'string'
        ? req.body.deviceId
        : undefined;
  return { userAgent, deviceId };
}

async function handleCustomerSignup(req: Request, res: Response): Promise<void> {
  const { phone, displayName, password } = req.body;

  if (!phone || !displayName || !password) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp đầy đủ số điện thoại, họ tên và mật khẩu.',
      },
    });
    return;
  }

  const trimmedPhone = String(phone).trim();
  const trimmedName = String(displayName).trim();

  if (!isValidVietnamesePhone(trimmedPhone)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam.',
      },
    });
    return;
  }

  if (!isValidDisplayName(trimmedName)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Họ và tên hoặc bí danh phải từ 2 đến 100 ký tự.',
      },
    });
    return;
  }

  if (!isValidPassword(password)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Mật khẩu phải có độ dài tối thiểu 6 ký tự.',
      },
    });
    return;
  }

  try {
    const alreadyRegistered = await phoneBloomService.isPhoneRegistered(trimmedPhone);
    if (alreadyRegistered) {
      res.status(409).json({
        success: false,
        error: {
          code: 'PHONE_ALREADY_EXISTS',
          message: 'Số điện thoại này đã có tài khoản trên hệ thống.',
          details: { phone: trimmedPhone },
        },
      });
      return;
    }

    const hashedPassword = await hashPassword(String(password));

    const customer = await prisma.customer.create({
      data: {
        phone: trimmedPhone,
        displayName: trimmedName,
        passwordHash: hashedPassword,
      },
    });

    phoneBloomService.recordPhone(customer.phone);

    const session = await issueAuthSession({
      actorType: AuthActorType.CUSTOMER,
      actorId: customer.id,
      phone: customer.phone,
      displayName: customer.displayName,
      role: 'customer',
      ...getRequestSessionMeta(req),
    });

    authLogger.info('Customer signed up', { userId: customer.id });
    res.status(201).json({
      success: true,
      data: {
        token: session.token,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        customer: {
          id: customer.id,
          phone: customer.phone,
          displayName: customer.displayName,
          createdAt: customer.createdAt.toISOString(),
          updatedAt: customer.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      phoneBloomService.recordPhone(trimmedPhone);
      res.status(409).json({
        success: false,
        error: {
          code: 'PHONE_ALREADY_EXISTS',
          message: 'Số điện thoại này đã có tài khoản trên hệ thống.',
          details: { phone: trimmedPhone },
        },
      });
      return;
    }
    sendRouteError(req, res, error, 'SERVER_ERROR');
  }
}

async function handleCustomerLogin(req: Request, res: Response): Promise<void> {
  const { phone, password } = req.body;

  if (!phone || !password) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ số điện thoại và mật khẩu.',
      },
    });
    return;
  }

  const trimmedPhone = String(phone).trim();

  try {
    const customer = await prisma.customer.findUnique({ where: { phone: trimmedPhone } });
    if (!customer) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Số điện thoại hoặc mật khẩu không chính xác.',
        },
      });
      return;
    }

    if (customer.passwordHash) {
      const isMatch = await verifyPassword(String(password), customer.passwordHash);
      if (!isMatch) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Số điện thoại hoặc mật khẩu không chính xác.',
          },
        });
        return;
      }
    } else if (!isValidPassword(password)) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Số điện thoại hoặc mật khẩu không chính xác.',
        },
      });
      return;
    }

    const session = await issueAuthSession({
      actorType: AuthActorType.CUSTOMER,
      actorId: customer.id,
      phone: customer.phone,
      displayName: customer.displayName,
      role: 'customer',
      ...getRequestSessionMeta(req),
    });

    authLogger.info('Customer logged in', { userId: customer.id });
    res.json({
      success: true,
      data: {
        token: session.token,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        customer: {
          id: customer.id,
          phone: customer.phone,
          displayName: customer.displayName,
          createdAt: customer.createdAt.toISOString(),
          updatedAt: customer.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      phoneBloomService.recordPhone(trimmedPhone);
      res.status(409).json({
        success: false,
        error: {
          code: 'PHONE_ALREADY_EXISTS',
          message: 'Số điện thoại này đã có tài khoản trên hệ thống.',
          details: { phone: trimmedPhone },
        },
      });
      return;
    }
    sendRouteError(req, res, error, 'SERVER_ERROR');
  }
}

async function handleStaffLogin(req: Request, res: Response): Promise<void> {
  const { phone, role, intendedRole, password } = req.body;

  if (!phone) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Vui lòng nhập số điện thoại nhân sự.' },
    });
    return;
  }

  if (!password || String(password).length === 0) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Vui lòng nhập mật khẩu nhân sự.' },
    });
    return;
  }

  const trimmedPhone = String(phone).trim();

  try {
    const staff = await prisma.staff.findUnique({ where: { phone: trimmedPhone } });
    if (!staff) {
      res.status(404).json({
        success: false,
        error: { code: 'STAFF_NOT_FOUND', message: 'Không tìm thấy tài khoản nhân sự với số điện thoại này.' },
      });
      return;
    }

    if (staff.status === 'INACTIVE') {
      res.status(403).json({
        success: false,
        error: { code: 'STAFF_INACTIVE', message: 'Tài khoản nhân sự đã bị vô hiệu hóa.' },
      });
      return;
    }

    const requestedRole = (intendedRole || role || '').toString().toLowerCase();
    const actualRole = staff.role.toLowerCase() as 'staff' | 'coordinator';

    if (requestedRole && requestedRole !== actualRole) {
      res.status(403).json({
        success: false,
        roleMismatch: true,
        error: {
          code: 'ROLE_MISMATCH',
          message: `Tài khoản hiện tại không có quyền truy cập với vai trò ${
            requestedRole === 'coordinator' ? 'Điều phối' : 'Nhân viên'
          }.`,
        },
      });
      return;
    }

    if (!staff.passwordHash || !(await verifyPassword(String(password), staff.passwordHash))) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Số điện thoại hoặc mật khẩu nhân sự không chính xác.',
        },
      });
      return;
    }

    const session = await issueAuthSession({
      actorType: AuthActorType.STAFF,
      actorId: staff.id,
      phone: staff.phone,
      displayName: staff.displayName,
      role: actualRole,
      status: staff.status,
      ...getRequestSessionMeta(req),
    });

    authLogger.info('Staff logged in', { userId: staff.id, role: actualRole });
    res.json({
      success: true,
      data: {
        token: session.token,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        role: actualRole,
        user: {
          id: staff.id,
          phone: staff.phone,
          displayName: staff.displayName,
          role: staff.role,
          status: staff.status,
          mustChangePassword: Boolean(staff.mustChangePassword),
          avatarKey: (staff as { avatarKey?: string | null }).avatarKey ?? null,
          createdAt: staff.createdAt.toISOString(),
          updatedAt: staff.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    sendRouteError(req, res, error, 'SERVER_ERROR');
  }
}

/**
 * POST /api/v1/auth/login (and /api/auth/login)
 * Legacy/general login endpoint supporting all 3 actors: Customer, Staff, and Coordinator.
 */
authRouter.post('/login', async (req: Request, res: Response<ApiResponse<AuthLoginResponse>>) => {
  const { phone, role, password } = req.body;

  if (!phone) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Phone number is required' },
    });
    return;
  }

  if ((role === 'customer' || !role) && password !== undefined) {
    await handleCustomerLogin(req, res);
    return;
  }

  if (role === 'staff' || role === 'coordinator') {
    await handleStaffLogin(req, res);
    return;
  }

  const trimmedPhone = String(phone).trim();

  try {
    // Default: Customer
    let customer = await prisma.customer.findUnique({ where: { phone: trimmedPhone } });
    if (!customer) {
      // Auto-create customer if first time
      customer = await prisma.customer.create({
        data: {
          phone: trimmedPhone,
          displayName: `Customer ${trimmedPhone.slice(-4)}`,
        },
      });
      phoneBloomService.recordPhone(customer.phone);
    }

    const session = await issueAuthSession({
      actorType: AuthActorType.CUSTOMER,
      actorId: customer.id,
      phone: customer.phone,
      displayName: customer.displayName,
      role: 'customer',
      ...getRequestSessionMeta(req),
    });

    res.json({
      success: true,
      data: {
        token: session.token,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        role: 'customer',
        user: {
          id: customer.id,
          phone: customer.phone,
          displayName: customer.displayName,
          createdAt: customer.createdAt.toISOString(),
          updatedAt: customer.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    sendRouteError(req, res, error, 'AUTH_FAILED');
  }
});

/**
 * GET /api/v1/auth/check-phone?phone=... (and /api/v1/auth/customer/check-phone)
 * Fast phone availability check backed by Bloom filter + DB verification on positive hit.
 */
async function handleCheckPhoneAvailability(req: Request, res: Response): Promise<void> {
  const rawPhone = typeof req.query.phone === 'string' ? req.query.phone : '';
  const normalizedPhone = normalizeVietnamesePhone(rawPhone);

  if (!isValidVietnamesePhone(normalizedPhone)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam.',
      },
    });
    return;
  }

  try {
    const result = await phoneBloomService.checkPhoneAvailability(normalizedPhone);
    res.json({
      success: true,
      data: {
        phone: result.phone,
        available: result.available,
        registered: result.registered,
      },
    });
  } catch (error) {
    sendRouteError(req, res, error, 'SERVER_ERROR');
  }
}

authRouter.get('/check-phone', handleCheckPhoneAvailability);
authRouter.get('/customer/check-phone', handleCheckPhoneAvailability);

/**
 * POST /api/v1/auth/customer/signup & POST /api/auth/signup
 * Customer Registration with Vietnamese phone validation, password hashing, and JWT issuance.
 */
authRouter.post('/customer/signup', handleCustomerSignup);
authRouter.post('/signup', handleCustomerSignup);

/**
 * POST /api/v1/auth/customer/login
 * Customer Login verifying phone and password credentials, and issuing JWT token.
 */
authRouter.post('/customer/login', handleCustomerLogin);

/**
 * POST /api/v1/auth/staff/login
 * Authentication for Field Staff and Coordinator with password verification, role mismatch prevention and stateful session issuance.
 */
authRouter.post('/staff/login', handleStaffLogin);

/**
 * POST /api/v1/auth/staff/change-password (and /api/auth/staff/change-password)
 * Allows staff/coordinator to change their password (mandatory on first login).
 * Revokes all active sessions so the user must log in again with the new password.
 */
authRouter.post(
  '/staff/change-password',
  authenticateToken,
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { currentPassword, newPassword } = req.body ?? {};
    const user = req.user!;

    if (!currentPassword || !newPassword) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.',
        },
      });
      return;
    }

    const nextPassword = String(newPassword);
    if (!isValidPassword(nextPassword)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
        },
      });
      return;
    }

    if (String(currentPassword) === nextPassword) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
        },
      });
      return;
    }

    try {
      const staff = await prisma.staff.findUnique({ where: { id: user.id } });
      if (!staff || !staff.passwordHash || !(await verifyPassword(String(currentPassword), staff.passwordHash))) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Mật khẩu hiện tại không chính xác.',
          },
        });
        return;
      }

      const passwordHash = await hashPassword(nextPassword);
      await prisma.staff.update({
        where: { id: staff.id },
        data: {
          passwordHash,
          mustChangePassword: false,
        },
      });

      await revokeAllActorSessions(AuthActorType.STAFF, staff.id, 'PASSWORD_CHANGED');
      authLogger.info('Staff changed password and revoked sessions', { userId: staff.id });

      res.json({
        success: true,
        data: {
          requiresRelogin: true,
          message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.',
        },
      });
    } catch (error) {
      sendRouteError(req, res, error, 'SERVER_ERROR');
    }
  }
);

/**
 * POST /api/v1/auth/refresh
 * Rotates refresh token and issues a new short-lived access JWT.
 */
authRouter.post('/refresh', async (req: Request, res: Response) => {
  const { refreshToken } = req.body ?? {};
  if (!refreshToken || typeof refreshToken !== 'string') {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Thiếu refreshToken để làm mới phiên.' },
    });
    return;
  }

  try {
    const refreshed = await refreshAuthSession(refreshToken, getRequestSessionMeta(req));
    res.json({
      success: true,
      data: {
        token: refreshed.token,
        refreshToken: refreshed.refreshToken,
        expiresAt: refreshed.expiresAt,
        role: refreshed.role,
      },
    });
  } catch (error) {
    if (error instanceof SessionAuthError) {
      logClassifiedError(req, res, error, error.statusCode);
      res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }
    sendRouteError(req, res, error, 'SERVER_ERROR');
  }
});

/**
 * POST /api/v1/auth/logout
 * Revokes the current AuthSession and optionally deactivates the device push token.
 */
authRouter.post('/logout', async (req: Request, res: Response) => {
  const { refreshToken, devicePushToken } = req.body ?? {};
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';

  try {
    if (bearerToken && bearerToken.split('.').length === 3) {
      const payload = await verifyJwt(bearerToken, ENV.AUTH_SECRET).catch(() => null);
      if (payload?.sid) {
        await revokeSessionById(payload.sid, 'LOGOUT', typeof devicePushToken === 'string' ? devicePushToken : null);
      }
    }
    if (typeof refreshToken === 'string' && refreshToken.trim()) {
      await revokeSessionByRefreshToken(
        refreshToken.trim(),
        'LOGOUT',
        typeof devicePushToken === 'string' ? devicePushToken : null
      );
    }
  } catch {
    // Best-effort revocation; always confirm logout to client
  }

  res.json({
    success: true,
    data: { message: 'Đăng xuất thành công.' },
  });
});

/**
 * POST /api/v1/auth/logout-all
 * Revokes all active sessions of the currently authenticated user.
 */
authRouter.post('/logout-all', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const actorType = user.role === 'customer' ? AuthActorType.CUSTOMER : AuthActorType.STAFF;
  await revokeAllActorSessions(actorType, user.id, 'LOGOUT_ALL');
  res.json({
    success: true,
    data: { message: 'Đã đăng xuất khỏi tất cả thiết bị.' },
  });
});

/**
 * GET /api/v1/auth/me (also /api/auth/me)
 * Session Verification and Profile Retrieval for all 3 Actors.
 */
authRouter.get('/me', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;

  if (user.role === 'customer') {
    res.json({
      success: true,
      data: {
        role: 'customer',
        user: {
          id: user.id,
          phone: user.phone,
          displayName: user.displayName,
        },
      },
    });
    return;
  }

  // Staff or Coordinator
  res.json({
    success: true,
    data: {
      role: user.role,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
        role: (user.role as string).toUpperCase(),
        status: user.status || 'ACTIVE',
        mustChangePassword: Boolean(user.mustChangePassword),
        avatarKey: user.avatarKey ?? null,
      },
    },
  });
});
