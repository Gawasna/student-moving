import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { JobStatus, BookingStatus } from '@student-moving/shared';

/**
 * API Integration Test: Job Lifecycle, OCC Concurrency & Assignment Pipeline
 * Layer: Integration / System Boundary
 * Boundary: HTTP Request -> Domain Invariants -> Database Persistence -> HTTP Response
 * Traceability:
 * - specs/foundation/ARCH-CORE-DOMAIN-MODEL.md (Section 3: Job State Machine)
 * - contracts/CONTRACT-DATABASE-SCHEMA.md (Actor Assignment Invariant & Version OCC)
 * - specs/migrations/MIGRATION-001-COORDINATOR-ACTOR.md
 */
describe('API Integration: Job Routes & Invariants', () => {
  let server: http.Server;
  let baseUrl: string;

  let testCustomerId: string;
  let fieldStaffId: string;
  let coordinatorStaffId: string;
  let testJobId: string;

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

    if (coord) {
      coordinatorStaffId = coord.id;
    } else {
      const createdCoord = await prisma.staff.create({
        data: { phone: '0989999222', displayName: 'Coordinator Test', role: 'COORDINATOR' },
      });
      coordinatorStaffId = createdCoord.id;
    }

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

    if (testCustomerId) {
      await prisma.booking.deleteMany({ where: { customerId: testCustomerId } }).catch(() => {});
      await prisma.customer.delete({ where: { id: testCustomerId } }).catch(() => {});
    }

    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('1. State Transition Violations & OCC Conflicts', () => {
    it('should reject state transition skipping steps (e.g. ASSIGNED -> COMPLETED) (HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: JobStatus.COMPLETED,
          expectedVersion: 1,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'INVALID_TRANSITION');
    });

    it('should reject state transition when client expectedVersion is stale (OCC Conflict HTTP 409)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: JobStatus.IN_PROGRESS,
          expectedVersion: 999,
        }),
      });

      assert.strictEqual(res.status, 409);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'OCC_CONFLICT');
    });

    it('should successfully transition job to IN_PROGRESS and increment version to 2 (HTTP 200)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: JobStatus.IN_PROGRESS,
          expectedVersion: 1,
        }),
      });

      assert.strictEqual(res.status, 200);
      const json = (await res.json()) as any;
      assert.strictEqual(json.data?.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(json.data?.version, 2);

      const dbJob = await prisma.job.findUnique({ where: { id: testJobId } });
      assert.strictEqual(dbJob?.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(dbJob?.version, 2);
    });
  });

  describe('2. Actor Assignment Invariant Enforcement', () => {
    it('should reject assigning a coordinator to the job (Assignment Invariant HTTP 400)', async () => {
      const res = await fetch(`${baseUrl}/api/jobs/${testJobId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: coordinatorStaffId,
          expectedVersion: 2,
        }),
      });

      assert.strictEqual(res.status, 400);
      const json = (await res.json()) as any;
      assert.strictEqual(json.error?.code, 'ASSIGNMENT_ROLE_VIOLATION');
      assert.match(json.error?.message, /Actor model violation/i);
    });
  });
});
