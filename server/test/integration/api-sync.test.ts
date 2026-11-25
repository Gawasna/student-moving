import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';
import { BookingStatus, JobStatus, signJwt } from '@student-moving/shared';

describe('API Integration: Sync Batch Ingestion Pipeline', () => {
  let server: http.Server;
  let baseUrl: string;
  let staffId: string;
  let otherStaffId: string;
  let customerId: string;
  let jobId: string;
  let staffToken: string;
  let otherStaffToken: string;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const staff = await prisma.staff.create({
      data: { phone: `0971${Date.now().toString().slice(-6)}`, displayName: 'Sync Staff', role: 'STAFF' },
    });
    staffId = staff.id;
    const other = await prisma.staff.create({
      data: { phone: `0972${Date.now().toString().slice(-6)}`, displayName: 'Other Sync Staff', role: 'STAFF' },
    });
    otherStaffId = other.id;

    staffToken = await signJwt({ sub: staffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });
    otherStaffToken = await signJwt({ sub: otherStaffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });

    const customer = await prisma.customer.create({
      data: { phone: `0973${Date.now().toString().slice(-6)}`, displayName: 'Sync Customer' },
    });
    customerId = customer.id;

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: 'KTX Khu B',
        dropoffAddress: 'Quan 10',
        estimatedVolume: 1.5,
        preferredTime: new Date(Date.now() + 86400000),
        status: BookingStatus.CONFIRMED,
      },
    });

    const job = await prisma.job.create({
      data: {
        bookingId: booking.id,
        assignedStaffId: staffId,
        scheduledAt: new Date(Date.now() + 86400000),
        status: JobStatus.ASSIGNED,
        version: 1,
      },
    });
    jobId = job.id;
  });

  after(async () => {
    if (jobId) {
      await prisma.itemInspection.deleteMany({ where: { item: { jobId } } }).catch(() => {});
      await prisma.item.deleteMany({ where: { jobId } }).catch(() => {});
      await prisma.job.delete({ where: { id: jobId } }).catch(() => {});
    }
    if (customerId) {
      await prisma.booking.deleteMany({ where: { customerId } }).catch(() => {});
      await prisma.customer.delete({ where: { id: customerId } }).catch(() => {});
    }
    if (staffId) await prisma.staff.delete({ where: { id: staffId } }).catch(() => {});
    if (otherStaffId) await prisma.staff.delete({ where: { id: otherStaffId } }).catch(() => {});
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('should reject unauthenticated sync requests (HTTP 401)', async () => {
    const res = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: 'test', operations: [] }),
    });
    assert.strictEqual(res.status, 401);
  });

  it('should accept offline batch operations for assigned staff and enforce ownership for others', async () => {
    const res = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        clientId: 'client-offline-device-integration',
        operations: [
          {
            operationId: 'op-integration-001',
            jobId,
            type: 'CHECK_IN',
            payload: { pickupCheckinAt: new Date().toISOString() },
            status: 'PENDING_SYNC',
            retryCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    });

    assert.strictEqual(res.status, 200);
    const json = (await res.json()) as {
      success: boolean;
      data?: { results?: Array<{ operationId: string; success: boolean }>; syncedAt?: string };
    };
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.data?.results?.length, 1);
    assert.strictEqual(json.data?.results[0]?.operationId, 'op-integration-001');
    assert.strictEqual(json.data?.results[0]?.success, true);
    assert.ok(json.data?.syncedAt);

    // Ownership check: other staff cannot mutate this job via sync
    const forbiddenRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherStaffToken}`,
      },
      body: JSON.stringify({
        clientId: 'client-other',
        operations: [
          {
            operationId: 'op-forbidden-001',
            jobId,
            type: 'CREATE_ITEM',
            payload: { id: 'item-forbidden-1', name: 'TV', quantity: 1 },
            status: 'PENDING_SYNC',
            retryCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    });
    assert.strictEqual(forbiddenRes.status, 200);
    const forbiddenJson = (await forbiddenRes.json()) as {
      data?: { results?: Array<{ success: boolean; errorCode?: string }> };
    };
    assert.strictEqual(forbiddenJson.data?.results?.[0]?.success, false);
    assert.strictEqual(forbiddenJson.data?.results?.[0]?.errorCode, 'FORBIDDEN');
  });
});
