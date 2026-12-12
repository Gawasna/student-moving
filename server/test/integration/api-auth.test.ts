import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { signJwt, hashPassword } from '@student-moving/shared';
import { ENV } from '../../src/config/env';

/**
 * API Integration Test: Authentication Pipeline
 * Layer: Integration / System Boundary
 * Boundary: HTTP Request -> Validation -> Database Persistence -> HTTP Response
 * Traceability:
 * - contracts/CONTRACT-HTTP-API.md (Section 12a: Customer Authentication)
 * - contracts/CONTRACT-AUTH-SIGNUP.md
 * - contracts/CONTRACT-AUTH-LOGIN.md
 */
describe('API Integration: Authentication Pipeline', () => {
  let server: http.Server;
  let baseUrl: string;

  const uniqueSuffix = Date.now().toString().slice(-6);
  const testPhone = `0972${uniqueSuffix}`;
  const testName = 'Khách Hàng Integration Test';
  const testPassword = 'securePassword2026';

  const testStaffPassword = process.env.SEED_STAFF_PASSWORD || 'Staff@2026';

  let createdCustomerId: string;
  let testStaffFixture: { id: string; phone: string };
  let testCoordinatorFixture: { id: string; phone: string };
  let customerJwtToken: string;
  let customerRefreshToken: string;
  let staffJwtToken: string;
  let staffRefreshToken: string;
  let coordinatorJwtToken: string;

  before(async () => {
    const hashed = await hashPassword(testStaffPassword);
    const [createdStaff, createdCoordinator] = await Promise.all([
      prisma.staff.create({
        data: {
          phone: `0973${uniqueSuffix}`,
          displayName: 'Auth Test Field Staff',
          passwordHash: hashed,
          role: 'STAFF',
          status: 'ACTIVE',
        },
      }),
      prisma.staff.create({
        data: {
          phone: `0974${uniqueSuffix}`,
          displayName: 'Auth Test Coordinator',
          passwordHash: hashed,
          role: 'COORDINATOR',
          status: 'ACTIVE',
        },
      }),
    ]);
    testStaffFixture = { id: createdStaff.id, phone: createdStaff.phone };
    testCoordinatorFixture = { id: createdCoordinator.id, phone: createdCoordinator.phone };

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  let inactiveStaffId: string;

  after(async () => {
    const staffIds = [inactiveStaffId, testStaffFixture?.id, testCoordinatorFixture?.id].filter(Boolean);
    if (staffIds.length > 0) {
      await prisma.authSession.deleteMany({ where: { actorId: { in: staffIds } } }).catch(() => {});
      await prisma.staff.deleteMany({ where: { id: { in: staffIds } } }).catch(() => {});
    }

    if (createdCustomerId) {
      await prisma.authSession.deleteMany({ where: { actorId: createdCustomerId } }).catch(() => {});
      await prisma.booking.deleteMany({ where: { customerId: createdCustomerId } }).catch(() => {});
      await prisma.customer.delete({ where: { id: createdCustomerId } }).catch(() => {});
    }

    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('1. Customer Signup Pipeline (POST /api/v1/auth/customer/signup)', () => {
    it('should reject signup with missing required fields (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
    });

    it('should reject signup with invalid Vietnamese phone number (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '0123456789',
          displayName: testName,
          password: testPassword,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
      assert.match(json.error?.message, /10 chữ số hợp lệ/i);
    });

    it('should reject signup when password is shorter than 6 characters (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          displayName: testName,
          password: '123',
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
      assert.match(json.error?.message, /tối thiểu 6 ký tự/i);
    });

    it('should reject signup when displayName is too short (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          displayName: ' ',
          password: testPassword,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
      assert.match(json.error?.message, /từ 2 đến 100 ký tự/i);
    });

    it('should successfully register a customer, hash password, and issue JWT session token (HTTP 201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          displayName: testName,
          password: testPassword,
        }),
      });

      assert.strictEqual(res.status, 201);
      const json = (await res.json()) as any;
      assert.ok(json.data?.token);
      assert.ok(json.data?.refreshToken);
      assert.ok(json.data?.expiresAt);
      customerJwtToken = json.data.token;
      customerRefreshToken = json.data.refreshToken;
      assert.strictEqual(json.data?.customer?.phone, testPhone);
      assert.strictEqual(json.data?.customer?.displayName, testName);
      assert.ok(json.data?.customer?.id);

      createdCustomerId = json.data.customer.id;
    });

    it('should reject duplicate registration with 409 PHONE_ALREADY_EXISTS', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          displayName: 'Trùng Số Điện Thoại',
          password: 'newPassword123',
        }),
      });

      assert.strictEqual(res.status, 409);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'PHONE_ALREADY_EXISTS');
    });
  });

  describe('2. Customer Login Pipeline (POST /api/v1/auth/customer/login)', () => {
    it('should return neutral 401 error when phone number does not exist (anti user-enumeration)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '0979888777',
          password: 'somePassword',
        }),
      });

      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'INVALID_CREDENTIALS');
      assert.strictEqual(json.error?.message, 'Số điện thoại hoặc mật khẩu không chính xác.');
    });

    it('should reject login when password does not match (HTTP 401 INVALID_CREDENTIALS)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          password: 'incorrectPassword123',
        }),
      });

      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'INVALID_CREDENTIALS');
    });

    it('should successfully log in the registered customer and return session token (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/customer/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          password: testPassword,
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.ok(json.data?.token);
      assert.ok(json.data?.refreshToken);
      assert.ok(json.data?.expiresAt);
      customerJwtToken = json.data.token;
      customerRefreshToken = json.data.refreshToken;
      assert.strictEqual(json.data?.customer?.id, createdCustomerId);
    });
  });

  describe('3. Staff & Coordinator Dedicated Authentication (POST /api/v1/auth/staff/login)', () => {
    it('should return 400 when phone number is missing', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'staff' }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
    });

    it('should return 404 STAFF_NOT_FOUND when non-existent staff phone logs in', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '0988000000',
          password: testStaffPassword,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 404);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'STAFF_NOT_FOUND');
    });

    it('should reject staff login without password (HTTP 400 VALIDATION_ERROR)', async () => {
      const sampleStaff = testStaffFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleStaff.phone,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
    });

    it('should reject staff login with wrong password (HTTP 401 INVALID_CREDENTIALS)', async () => {
      const sampleStaff = testStaffFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleStaff.phone,
          password: 'wrong-password-123',
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'INVALID_CREDENTIALS');
    });

    it('should authenticate registered field staff and issue JWT token (HTTP 200)', async () => {
      const sampleStaff = testStaffFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleStaff.phone,
          password: testStaffPassword,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'staff');
      assert.strictEqual(json.data?.user?.id, sampleStaff.id);
      assert.ok(json.data?.token);
      assert.ok(json.data?.refreshToken);
      staffJwtToken = json.data.token;
      staffRefreshToken = json.data.refreshToken;
    });

    it('should authenticate registered coordinator and issue JWT token (HTTP 200)', async () => {
      const sampleCoordinator = testCoordinatorFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleCoordinator.phone,
          password: testStaffPassword,
          role: 'coordinator',
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'coordinator');
      assert.strictEqual(json.data?.user?.id, sampleCoordinator.id);
      assert.strictEqual(json.data?.user?.role, 'COORDINATOR');
      assert.ok(json.data?.token);
      coordinatorJwtToken = json.data.token;
    });

    it('should prevent role mismatch: field staff attempting coordinator login returns HTTP 403 ROLE_MISMATCH', async () => {
      const sampleStaff = testStaffFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleStaff.phone,
          password: testStaffPassword,
          role: 'coordinator',
        }),
      });

      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'ROLE_MISMATCH');
      assert.match(json.error?.message, /Điều phối/i);
    });

    it('should prevent role mismatch: coordinator attempting staff login returns HTTP 403 ROLE_MISMATCH', async () => {
      const sampleCoordinator = testCoordinatorFixture;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleCoordinator.phone,
          password: testStaffPassword,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'ROLE_MISMATCH');
      assert.match(json.error?.message, /Nhân viên/i);
    });

    it('should reject inactive staff account with HTTP 403 STAFF_INACTIVE', async () => {
      const inactive = await prisma.staff.create({
        data: {
          phone: `0989${Date.now().toString().slice(-6)}`,
          displayName: 'Nhân Sự Bị Vô Hiệu',
          passwordHash: await hashPassword(testStaffPassword),
          role: 'STAFF',
          status: 'INACTIVE',
        },
      });
      inactiveStaffId = inactive.id;

      const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: inactive.phone,
          password: testStaffPassword,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'STAFF_INACTIVE');
    });
  });

  describe('4. Legacy Login Endpoint Compatibility (POST /api/auth/login)', () => {
    it('should authenticate registered field staff on /api/auth/login (HTTP 200) and revoke prior staff session', async () => {
      const sampleStaff = testStaffFixture;

      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleStaff.phone,
          password: testStaffPassword,
          role: 'staff',
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'staff');
      assert.strictEqual(json.data?.user?.id, sampleStaff.id);
      assert.ok(json.data?.token);

      // Previous staff token from section 3 should now be revoked (single active shift session)
      const oldMeRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${staffJwtToken}` },
      });
      assert.strictEqual(oldMeRes.status, 401);
      const oldMeJson = (await oldMeRes.json()) as any;
      assert.strictEqual(oldMeJson.error?.code, 'AUTH_REVOKED');

      staffJwtToken = json.data.token;
      staffRefreshToken = json.data.refreshToken;
    });

    it('should authenticate registered coordinator on /api/auth/login (HTTP 200)', async () => {
      const sampleCoordinator = testCoordinatorFixture;

      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: sampleCoordinator.phone,
          password: testStaffPassword,
          role: 'coordinator',
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'coordinator');
      assert.strictEqual(json.data?.user?.id, sampleCoordinator.id);
      coordinatorJwtToken = json.data.token;
    });
  });

  describe('5. Session Verification & Maintenance Pipeline (GET /api/v1/auth/me)', () => {
    it('should reject requests without authorization header (HTTP 401 AUTH_REQUIRED)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`);
      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'AUTH_REQUIRED');
    });

    it('should reject invalid or malformed tokens (HTTP 401 AUTH_INVALID)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: 'Bearer invalid-token-xyz' },
      });
      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'AUTH_INVALID');
    });

    it('should verify and maintain active session for Customer with real JWT (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${customerJwtToken}` },
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'customer');
      assert.strictEqual(json.data?.user?.id, createdCustomerId);
      assert.strictEqual(json.data?.user?.phone, testPhone);
    });

    it('should verify and maintain active session for Staff with real JWT (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${staffJwtToken}` },
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'staff');
      assert.strictEqual(json.data?.user?.role, 'STAFF');
    });

    it('should verify and maintain active session for Coordinator with real JWT (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${coordinatorJwtToken}` },
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'coordinator');
      assert.strictEqual(json.data?.user?.role, 'COORDINATOR');
    });

    it('should support legacy mock tokens for backward compatibility (HTTP 200)', async () => {
      const customerToken = `mock-jwt-customer-${createdCustomerId}`;
      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data?.role, 'customer');
      assert.strictEqual(json.data?.user?.id, createdCustomerId);
    });

    it('should reject expired JWT token with HTTP 401 AUTH_INVALID', async () => {
      // Create an expired JWT token
      const expiredToken = await signJwt(
        {
          sub: createdCustomerId,
          phone: testPhone,
          role: 'customer',
          exp: Math.floor(Date.now() / 1000) - 3600, // Expired 1h ago
        },
        ENV.AUTH_SECRET
      );

      const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });

      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'AUTH_INVALID');
    });
  });

  describe('6. Refresh Token Rotation & Logout Revocation', () => {
    it('should rotate customer refresh token and reject reuse of old refresh token', async () => {
      const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: customerRefreshToken }),
      });

      assert.strictEqual(refreshRes.status, 200);
      const refreshJson = (await refreshRes.json()) as any;
      assert.ok(refreshJson.data?.token);
      assert.ok(refreshJson.data?.refreshToken);
      assert.notStrictEqual(refreshJson.data.refreshToken, customerRefreshToken);

      const newAccessToken = refreshJson.data.token;
      const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${newAccessToken}` },
      });
      assert.strictEqual(meRes.status, 200);

      // Reusing old refresh token must fail and revoke active sessions
      const reuseRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: customerRefreshToken }),
      });
      assert.strictEqual(reuseRes.status, 401);
      const reuseJson = (await reuseRes.json()) as any;
      assert.strictEqual(reuseJson.error?.code, 'AUTH_REVOKED');
    });

    it('should revoke staff session immediately on POST /api/v1/auth/logout', async () => {
      const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${staffJwtToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: staffRefreshToken }),
      });
      assert.strictEqual(logoutRes.status, 200);

      const meAfterLogout = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${staffJwtToken}` },
      });
      assert.strictEqual(meAfterLogout.status, 401);
      const meJson = (await meAfterLogout.json()) as any;
      assert.strictEqual(meJson.error?.code, 'AUTH_REVOKED');
    });
  });
});
