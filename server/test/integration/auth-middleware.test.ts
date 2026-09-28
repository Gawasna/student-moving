import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import express, { Express, Response } from 'express';
import { prisma } from '../../src/db/prisma';
import {
  authMiddleware,
  requireRole,
  requireOwnership,
  AuthenticatedRequest,
} from '../../src/middlewares/auth.middleware';
import { signJwt } from '@student-moving/shared';
import { ENV } from '../../src/config/env';

/**
 * Middleware Unit & Integration Test: authMiddleware, requireRole, requireOwnership
 * Tests the security boundaries and access controls for all 3 actors.
 */
describe('Middleware: Auth, Role, and Ownership Guards', () => {
  let server: http.Server;
  let baseUrl: string;

  let customerToken: string;
  let otherCustomerToken: string;
  let staffToken: string;
  let coordinatorToken: string;

  let customerId: string;
  let otherCustomerId: string;

  before(async () => {
    // Seed test customers
    const unique = Date.now().toString().slice(-6);
    const c1 = await prisma.customer.create({
      data: { phone: `0931${unique}`, displayName: 'Owner Customer' },
    });
    customerId = c1.id;

    const c2 = await prisma.customer.create({
      data: { phone: `0932${unique}`, displayName: 'Other Customer' },
    });
    otherCustomerId = c2.id;

    customerToken = await signJwt(
      { sub: c1.id, phone: c1.phone, role: 'customer', displayName: c1.displayName },
      ENV.AUTH_SECRET
    );

    otherCustomerToken = await signJwt(
      { sub: c2.id, phone: c2.phone, role: 'customer', displayName: c2.displayName },
      ENV.AUTH_SECRET
    );

    // Fetch seeded staff and coordinator
    const staff = await prisma.staff.findFirst({ where: { role: 'STAFF', status: 'ACTIVE' } });
    if (staff) {
      staffToken = await signJwt(
        { sub: staff.id, phone: staff.phone, role: 'staff', displayName: staff.displayName, status: staff.status },
        ENV.AUTH_SECRET
      );
    }

    const coord = await prisma.staff.findFirst({ where: { role: 'COORDINATOR', status: 'ACTIVE' } });
    if (coord) {
      coordinatorToken = await signJwt(
        { sub: coord.id, phone: coord.phone, role: 'coordinator', displayName: coord.displayName, status: coord.status },
        ENV.AUTH_SECRET
      );
    }

    // Set up test express app with routes protected by guards
    const app: Express = express();
    app.use(express.json());

    // Public route
    app.get('/test/public', (_req, res) => res.json({ ok: true }));

    // Protected route: any authenticated user
    app.get('/test/protected', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true, user: req.user });
    });

    // Customer-only route
    app.get('/test/customer-only', authMiddleware, requireRole('customer'), (_req, res) => {
      res.json({ ok: true, resource: 'customer_area' });
    });

    // Staff-only route (field operators)
    app.get('/test/staff-only', authMiddleware, requireRole('staff'), (_req, res) => {
      res.json({ ok: true, resource: 'staff_area' });
    });

    // Coordinator-only route
    app.get('/test/coordinator-only', authMiddleware, requireRole('coordinator'), (_req, res) => {
      res.json({ ok: true, resource: 'coordinator_area' });
    });

    // Internal staff route (staff + coordinator)
    app.get('/test/internal-only', authMiddleware, requireRole('staff', 'coordinator'), (_req, res) => {
      res.json({ ok: true, resource: 'internal_area' });
    });

    // Ownership-protected route: GET /test/customer-profile/:id
    app.get(
      '/test/customer-profile/:id',
      authMiddleware,
      requireOwnership((req) => req.params.id, ['coordinator']),
      (req: AuthenticatedRequest, res: Response) => {
        res.json({ ok: true, profileId: req.params.id, accessedBy: req.user?.id });
      }
    );

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (customerId) {
      await prisma.customer.delete({ where: { id: customerId } }).catch(() => {});
    }
    if (otherCustomerId) {
      await prisma.customer.delete({ where: { id: otherCustomerId } }).catch(() => {});
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('1. authMiddleware Boundary Checks', () => {
    it('should reject request without Bearer token (HTTP 401 AUTH_REQUIRED)', async () => {
      const res = await fetch(`${baseUrl}/test/protected`);
      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'AUTH_REQUIRED');
    });

    it('should allow authenticated request and attach user principal to req.user (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/protected`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.ok, true);
      assert.strictEqual(json.user?.id, customerId);
      assert.strictEqual(json.user?.role, 'customer');
    });
  });

  describe('2. requireRole Authorization Guard', () => {
    it('should allow customer to access customer-only route (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/customer-only`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      assert.strictEqual(res.status, 200);
    });

    it('should reject staff from accessing customer-only route (HTTP 403 FORBIDDEN)', async () => {
      const res = await fetch(`${baseUrl}/test/customer-only`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'FORBIDDEN');
    });

    it('should allow staff to access staff-only route (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/staff-only`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      assert.strictEqual(res.status, 200);
    });

    it('should reject coordinator from accessing staff-only field route (HTTP 403 FORBIDDEN)', async () => {
      const res = await fetch(`${baseUrl}/test/staff-only`, {
        headers: { Authorization: `Bearer ${coordinatorToken}` },
      });
      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'FORBIDDEN');
    });

    it('should allow coordinator to access coordinator-only route (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/coordinator-only`, {
        headers: { Authorization: `Bearer ${coordinatorToken}` },
      });
      assert.strictEqual(res.status, 200);
    });

    it('should reject field staff from accessing coordinator-only route (HTTP 403 FORBIDDEN)', async () => {
      const res = await fetch(`${baseUrl}/test/coordinator-only`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'FORBIDDEN');
    });

    it('should allow both staff and coordinator to access internal-only route (HTTP 200)', async () => {
      const res1 = await fetch(`${baseUrl}/test/internal-only`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      assert.strictEqual(res1.status, 200);

      const res2 = await fetch(`${baseUrl}/test/internal-only`, {
        headers: { Authorization: `Bearer ${coordinatorToken}` },
      });
      assert.strictEqual(res2.status, 200);
    });

    it('should reject customer from accessing internal-only route (HTTP 403 FORBIDDEN)', async () => {
      const res = await fetch(`${baseUrl}/test/internal-only`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      assert.strictEqual(res.status, 403);
    });
  });

  describe('3. requireOwnership Verification Guard', () => {
    it('should allow customer to access their own resource (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/customer-profile/${customerId}`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.profileId, customerId);
    });

    it('should strictly reject customer from accessing another customer resource (HTTP 403 FORBIDDEN)', async () => {
      const res = await fetch(`${baseUrl}/test/customer-profile/${customerId}`, {
        headers: { Authorization: `Bearer ${otherCustomerToken}` },
      });
      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'FORBIDDEN');
    });

    it('should allow coordinator to access any customer resource with elevated permission (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/test/customer-profile/${customerId}`, {
        headers: { Authorization: `Bearer ${coordinatorToken}` },
      });
      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.profileId, customerId);
    });
  });
});
