import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';
import { JobStatus, BookingStatus, signJwt } from '@student-moving/shared';

describe('API Integration: Job Routes & Invariants', () => {
  let server: http.Server;
  let baseUrl: string;

  let testCustomerId: string;
  let fieldStaffId: string;
  let otherStaffId: string;
  let coordinatorStaffId: string;
  let testJobId: string;
  let fieldStaffToken: string;
  let otherStaffToken: string;
  let coordinatorToken: string;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const staffList = await prisma.staff.findMany();
    const staff = staffList.find((s) => s.role === 'STAFF');
    const coord = staffList.find((s) => s.role === 'COORDINATOR');

    if (staff) {
      fieldStaffId = staff.id;
    } else {
      const createdStaff = await prisma.staff.create({
        data: { phone: '0981999111', displayName: 'Field Staff Test', role: 'STAFF' },
      });
      fieldStaffId = createdStaff.id;
    }

    const otherStaff = await prisma.staff.create({
      data: { phone: `0982${Date.now().toString().slice(-6)}`, displayName: 'Other Staff Test', role: 'STAFF' },
    });
    otherStaffId = otherStaff.id;

    if (coord) {
      coordinatorStaffId = coord.id;
    } else {
      const createdCoord = await prisma.staff.create({
        data: { phone: '0989999222', displayName: 'Coordinator Test', role: 'COORDINATOR' },
      });
      coordinatorStaffId = createdCoord.id;
    }

    fieldStaffToken = await signJwt({ sub: fieldStaffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });
    otherStaffToken = await signJwt({ sub: otherStaffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });
    coordinatorToken = await signJwt({ sub: coordinatorStaffId, role: 'coordinator' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });

    const customer = await prisma.customer.create({
      data: { phone: `0966${Date.now().toString().slice(-6)}`, displayName: 'Customer Job Test' },
    });
    testCustomerId = customer.id;

    const booking = await prisma.booking.create({
      data: {
        customerId: testCustomerId,
        pickupAddress: 'KTX Khu A, DHQG TP.HCM',
        dropoffAddress: '456 Le Van Viet, Quan 9',
        estimatedVolume: 2.0,
        preferredTime: new Date(Date.now() + 86400000),
        status: BookingStatus.CONFIRMED,
      },
    });

    const job = await prisma.job.create({
      data: {
        bookingId: booking.id,
        assignedStaffId: fieldStaffId,
        scheduledAt: new Date(Date.now() + 86400000),
        status: JobStatus.ASSIGNED,
        version: 1,
      },
    });
    testJobId = job.id;
  });

  after(async () => {
    if (testJobId) {
      await prisma.itemInspection.deleteMany({ where: { item: { jobId: testJobId } } }).catch(() => {});
      await prisma.item.deleteMany({ where: { jobId: testJobId } }).catch(() => {});
      await prisma.job.delete({ where: { id: testJobId } }).catch(() => {});
    }

    if (otherStaffId) {
      await prisma.staff.delete({ where: { id: otherStaffId } }).catch(() => {});
    }

    if (testCustomerId) {
      await prisma.booking.deleteMany({ where: { customerId: testCustomerId } }).catch(() => {});
      await prisma.customer.delete({ where: { id: testCustomerId } }).catch(() => {});
    }

    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('0. Mandatory Auth, RBAC & Ownership', () => {
    it('should reject unauthenticated requests (HTTP 401)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}`);
      assert.strictEqual(res.status, 401);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.strictEqual(json.error?.code, 'AUTH_REQUIRED');
    });

    it('should forbid a different staff member from accessing or mutating another staff job (HTTP 403)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}`, {
        headers: { Authorization: `Bearer ${otherStaffToken}` },
      });
      assert.strictEqual(res.status, 403);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.strictEqual(json.error?.code, 'FORBIDDEN');
    });
  });

  describe('1. State Transition Violations & OCC Conflicts', () => {
    it('should reject state transition skipping steps (e.g. ASSIGNED -> COMPLETED) (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fieldStaffToken}`,
        },
        body: JSON.stringify({
          status: JobStatus.COMPLETED,
          expectedVersion: 1,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.strictEqual(json.error?.code, 'INVALID_TRANSITION');
    });

    it('should reject state transition when client expectedVersion is stale (OCC Conflict HTTP 409)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fieldStaffToken}`,
        },
        body: JSON.stringify({
          status: JobStatus.IN_PROGRESS,
          expectedVersion: 999,
        }),
      });

      assert.strictEqual(res.status, 409);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.strictEqual(json.error?.code, 'OCC_CONFLICT');
    });

    it('should successfully transition job to IN_PROGRESS and increment version to 2 (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fieldStaffToken}`,
        },
        body: JSON.stringify({
          status: JobStatus.IN_PROGRESS,
          expectedVersion: 1,
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as { data?: { status?: string; version?: number } };
      assert.strictEqual(json.data?.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(json.data?.version, 2);

      const dbJob = await prisma.job.findUnique({ where: { id: testJobId } });
      assert.strictEqual(dbJob?.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(dbJob?.version, 2);
    });
  });

  describe('2. Actor Assignment Invariant Enforcement', () => {
    it('should forbid non-coordinator staff from reassigning jobs (HTTP 403)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fieldStaffToken}`,
        },
        body: JSON.stringify({
          staffId: otherStaffId,
          expectedVersion: 2,
        }),
      });
      assert.strictEqual(res.status, 403);
    });

    it('should reject assigning a coordinator to the job (Assignment Invariant HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${coordinatorToken}`,
        },
        body: JSON.stringify({
          staffId: coordinatorStaffId,
          expectedVersion: 2,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as { error?: { code?: string; message?: string } };
      assert.strictEqual(json.error?.code, 'ASSIGNMENT_ROLE_VIOLATION');
      assert.match(json.error?.message || '', /Actor model violation/i);
    });
  });
});
