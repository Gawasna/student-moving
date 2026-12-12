import { Request, Response, NextFunction } from 'express';
import { AuthPrincipal, verifyJwt } from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';
import { isSessionActive, revokeAllActorSessions } from '../services/auth-session.service';

export interface AuthenticatedRequest extends Request {
  user?: AuthPrincipal;
}

/**
 * Authentication Middleware
 * Validates Bearer token from Authorization header and attaches principal to req.user.
 * Supports all 3 actors: customer, staff, and coordinator.
 * Handles both cryptographically signed JWT tokens (HMAC-SHA256) and mock/dev tokens.
 */
export async function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: {
        code: 'AUTH_REQUIRED',
        message: 'Yêu cầu mã xác thực phiên hợp lệ (Bearer token).',
      },
    });
    return;
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      error: {
        code: 'AUTH_REQUIRED',
        message: 'Mã xác thực phiên trống hoặc không hợp lệ.',
      },
    });
    return;
  }

  try {
    // 1. Customer Token Check: mock-jwt-customer-<id>
    if (token.startsWith('mock-jwt-customer-')) {
      const customerId = token.replace('mock-jwt-customer-', '');
      const customer = await prisma.customer.findUnique({ where: { id: customerId } });
      if (!customer) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_INVALID',
            message: 'Phiên khách hàng không tồn tại hoặc đã hết hạn.',
          },
        });
        return;
      }

      req.user = {
        id: customer.id,
        phone: customer.phone,
        displayName: customer.displayName,
        role: 'customer',
      };
      next();
      return;
    }

    // 2. Staff Token Check: mock-jwt-staff-<id>
    if (token.startsWith('mock-jwt-staff-')) {
      const staffId = token.replace('mock-jwt-staff-', '');
      const staff = await prisma.staff.findUnique({ where: { id: staffId } });
      if (!staff) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_INVALID',
            message: 'Phiên nhân viên không tồn tại hoặc đã hết hạn.',
          },
        });
        return;
      }

      if (staff.status === 'INACTIVE') {
        res.status(403).json({
          success: false,
          error: {
            code: 'STAFF_INACTIVE',
            message: 'Tài khoản nhân sự đã bị vô hiệu hóa.',
          },
        });
        return;
      }

      req.user = {
        id: staff.id,
        phone: staff.phone,
        displayName: staff.displayName,
        role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
        status: staff.status,
        avatarKey: (staff as { avatarKey?: string | null }).avatarKey ?? null,
      };
      next();
      return;
    }

    // 3. Coordinator Token Check: mock-jwt-coordinator-<id>
    if (token.startsWith('mock-jwt-coordinator-')) {
      const staffId = token.replace('mock-jwt-coordinator-', '');
      const staff = await prisma.staff.findUnique({ where: { id: staffId } });
      if (!staff) {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_INVALID',
            message: 'Phiên điều phối không tồn tại hoặc đã hết hạn.',
          },
        });
        return;
      }

      if (staff.status === 'INACTIVE') {
        res.status(403).json({
          success: false,
          error: {
            code: 'STAFF_INACTIVE',
            message: 'Tài khoản nhân sự đã bị vô hiệu hóa.',
          },
        });
        return;
      }

      req.user = {
        id: staff.id,
        phone: staff.phone,
        displayName: staff.displayName,
        role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
        status: staff.status,
        avatarKey: (staff as { avatarKey?: string | null }).avatarKey ?? null,
      };
      next();
      return;
    }

    // 4. Dev Token Fallback: dev-token-<phone>
    if (token.startsWith('dev-token-')) {
      const phone = token.replace('dev-token-', '');
      const staff = await prisma.staff.findUnique({ where: { phone } });
      if (staff) {
        if (staff.status === 'INACTIVE') {
          res.status(403).json({
            success: false,
            error: {
              code: 'STAFF_INACTIVE',
              message: 'Tài khoản nhân sự đã bị vô hiệu hóa.',
            },
          });
          return;
        }

        req.user = {
          id: staff.id,
          phone: staff.phone,
          displayName: staff.displayName,
          role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
          status: staff.status,
          avatarKey: (staff as { avatarKey?: string | null }).avatarKey ?? null,
        };
        next();
        return;
      }

      const customer = await prisma.customer.findUnique({ where: { phone } });
      if (customer) {
        req.user = {
          id: customer.id,
          phone: customer.phone,
          displayName: customer.displayName,
          role: 'customer',
        };
        next();
        return;
      }
    }

    // 5. Real JWT Token Verification (HS256)
    if (token.split('.').length === 3) {
      try {
        const payload = await verifyJwt(token, ENV.AUTH_SECRET);
        if (payload && payload.sub) {
          if (payload.sid) {
            const active = await isSessionActive(payload.sid);
            if (!active) {
              res.status(401).json({
                success: false,
                error: {
                  code: 'AUTH_REVOKED',
                  message: 'Phiên làm việc đã hết hạn hoặc bị thu hồi.',
                },
              });
              return;
            }
          }

          const role = String(payload.role || '').toLowerCase();
          if (role === 'customer') {
            const customer = await prisma.customer.findUnique({ where: { id: payload.sub } });
            if (!customer) {
              res.status(401).json({
                success: false,
                error: {
                  code: 'AUTH_INVALID',
                  message: 'Phiên khách hàng không tồn tại hoặc đã hết hạn.',
                },
              });
              return;
            }

            req.user = {
              id: customer.id,
              phone: customer.phone,
              displayName: customer.displayName,
              role: 'customer',
              sid: payload.sid,
            };
            next();
            return;
          } else if (role === 'staff' || role === 'coordinator') {
            const staff = await prisma.staff.findUnique({ where: { id: payload.sub } });
            if (!staff) {
              res.status(401).json({
                success: false,
                error: {
                  code: 'AUTH_INVALID',
                  message: 'Phiên nhân sự không tồn tại hoặc đã bị thu hồi.',
                },
              });
              return;
            }

            if (staff.status === 'INACTIVE') {
              await revokeAllActorSessions('STAFF', staff.id, 'STAFF_INACTIVE').catch(() => {});
              res.status(403).json({
                success: false,
                error: {
                  code: 'STAFF_INACTIVE',
                  message: 'Tài khoản nhân sự đã bị vô hiệu hóa.',
                },
              });
              return;
            }

            req.user = {
              id: staff.id,
              phone: staff.phone,
              displayName: staff.displayName,
              role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
              status: staff.status,
              avatarKey: (staff as { avatarKey?: string | null }).avatarKey ?? null,
              sid: payload.sid,
            };
            next();
            return;
          }
        }
      } catch {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_INVALID',
            message: 'Mã xác thực phiên không hợp lệ hoặc đã hết hạn.',
          },
        });
        return;
      }
    }

    // Token unknown / malformed
    res.status(401).json({
      success: false,
      error: {
        code: 'AUTH_INVALID',
        message: 'Mã token không đúng định dạng hoặc không hợp lệ.',
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: (error as Error).message,
      },
    });
  }
}

/**
 * Aliases for backwards compatibility and clarity
 */
export const authMiddleware = authenticateToken;

/**
 * Authorization Guard Middleware
 * Enforces that authenticated user possesses one of the allowed roles.
 */
export function requireRoles(...roles: Array<'customer' | 'staff' | 'coordinator'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Yêu cầu đăng nhập để truy cập tài nguyên này.',
        },
      });
      return;
    }

    if (!roles.includes(req.user.role as 'customer' | 'staff' | 'coordinator')) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Tài khoản với vai trò '${req.user.role}' không được phép truy cập tài nguyên này.`,
        },
      });
      return;
    }

    next();
  };
}

export const requireRole = requireRoles;

/**
 * Ownership Verification Guard Middleware
 * Enforces that current user owns the specified entity or has coordinator privilege.
 */
export function requireOwnership(
  getOwnerId: (req: AuthenticatedRequest) => string | undefined,
  allowedElevatedRoles: Array<'coordinator' | 'staff'> = ['coordinator']
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Yêu cầu đăng nhập để truy cập tài nguyên này.',
        },
      });
      return;
    }

    if (allowedElevatedRoles.includes(req.user.role as 'coordinator' | 'staff')) {
      next();
      return;
    }

    const ownerId = getOwnerId(req);
    if (!ownerId || ownerId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Bạn không có quyền truy cập hoặc chỉnh sửa tài nguyên của người dùng khác.',
        },
      });
      return;
    }

    next();
  };
}
