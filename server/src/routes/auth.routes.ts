import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  AuthLoginResponse,
  isValidVietnamesePhone,
  isValidDisplayName,
  isValidPassword,
  hashPassword,
  verifyPassword,
  signJwt,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';
import { authenticateToken, AuthenticatedRequest } from '../middlewares/auth.middleware';

export const authRouter = Router();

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
    const existing = await prisma.customer.findUnique({ where: { phone: trimmedPhone } });
    if (existing) {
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

    const token = await signJwt(
      {
        sub: customer.id,
        phone: customer.phone,
        role: 'customer',
        displayName: customer.displayName,
      },
      ENV.AUTH_SECRET
    );

    res.status(201).json({
      success: true,
      data: {
        token,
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
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: (error as Error).message },
    });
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

    const token = await signJwt(
      {
        sub: customer.id,
        phone: customer.phone,
        role: 'customer',
        displayName: customer.displayName,
      },
      ENV.AUTH_SECRET
    );

    res.json({
      success: true,
      data: {
        token,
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
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: (error as Error).message },
    });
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

  const trimmedPhone = String(phone).trim();

  try {
    if (role === 'staff' || role === 'coordinator') {
      const staff = await prisma.staff.findUnique({ where: { phone: trimmedPhone } });
      if (!staff) {
        res.status(404).json({
          success: false,
          error: { code: 'STAFF_NOT_FOUND', message: 'Staff with this phone number was not found' },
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

      const normalizedRole = staff.role.toLowerCase() as 'staff' | 'coordinator';

      const token = await signJwt(
        {
          sub: staff.id,
          phone: staff.phone,
          role: normalizedRole,
          displayName: staff.displayName,
          status: staff.status,
        },
        ENV.AUTH_SECRET
      );

      res.json({
        success: true,
        data: {
          token,
          role: normalizedRole,
          user: {
            id: staff.id,
            phone: staff.phone,
            displayName: staff.displayName,
            role: staff.role,
            status: staff.status,
            createdAt: staff.createdAt.toISOString(),
            updatedAt: staff.updatedAt.toISOString(),
          },
        },
      });
      return;
    }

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
    }

    const token = await signJwt(
      {
        sub: customer.id,
        phone: customer.phone,
        role: 'customer',
        displayName: customer.displayName,
      },
      ENV.AUTH_SECRET
    );

    res.json({
      success: true,
      data: {
        token,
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
    res.status(500).json({
      success: false,
      error: { code: 'AUTH_FAILED', message: (error as Error).message },
    });
  }
});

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
 * Authentication for Field Staff and Coordinator with role mismatch prevention and JWT generation.
 */
authRouter.post('/staff/login', async (req: Request, res: Response) => {
  const { phone, role, intendedRole, password } = req.body;

  if (!phone) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Phone number is required' },
    });
    return;
  }

  const trimmedPhone = String(phone).trim();

  try {
    const staff = await prisma.staff.findUnique({ where: { phone: trimmedPhone } });
    if (!staff) {
      res.status(404).json({
        success: false,
        error: { code: 'STAFF_NOT_FOUND', message: 'Staff with this phone number was not found' },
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

    // Role mismatch verification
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

    const token = await signJwt(
      {
        sub: staff.id,
        phone: staff.phone,
        role: actualRole,
        displayName: staff.displayName,
        status: staff.status,
      },
      ENV.AUTH_SECRET
    );

    res.json({
      success: true,
      data: {
        token,
        role: actualRole,
        user: {
          id: staff.id,
          phone: staff.phone,
          displayName: staff.displayName,
          role: staff.role,
          status: staff.status,
          createdAt: staff.createdAt.toISOString(),
          updatedAt: staff.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: (error as Error).message },
    });
  }
});

/**
 * POST /api/v1/auth/logout
 */
authRouter.post('/logout', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { message: 'Đăng xuất thành công.' },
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
      },
    },
  });
});
