import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  BookingCompleteness,
  BookingStatus,
  DisputeCategory,
  DisputeStatus,
  JobStatus,
  StaffRole,
  StaffStatus,
  hashPassword,
  signJwt,
} from '@student-moving/shared';
import { createApp } from '../src/app';
import { ENV } from '../src/config/env';
import { prisma } from '../src/db/prisma';
import { autoConfirmExpiredCompletedJobs } from '../src/services/job-mutation.service';

async function jsonRequest(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

describe('Job Dispute & Compensation Flow', () => {
  let server: http.Server;
  let baseUrl: string;
  let coordinatorId: string;
  let coordinatorToken: string;
  let staffId: string;
  let customerId: string;
  let customerToken: string;
  let bookingId: string;
  let jobId: string;
  let itemId: string;

  const uniqueSuffix = Date.now().toString().slice(-6);

  before(async () => {
    const coord = await prisma.staff.create({
      data: {
        phone: `0911${uniqueSuffix}`,
        displayName: 'Test Coordinator Dispute',
        role: StaffRole.COORDINATOR,
        status: StaffStatus.ACTIVE,
        mustChangePassword: false,
        passwordHash: await hashPassword('Coord@123'),
      },
    });
    coordinatorId = coord.id;
    coordinatorToken = await signJwt(
      {
        sub: coord.id,
        role: 'coordinator',
        displayName: coord.displayName,
        phone: coord.phone,
      },
      ENV.AUTH_SECRET
    );

    const staff = await prisma.staff.create({
      data: {
        phone: `0912${uniqueSuffix}`,
        displayName: 'Test Staff Dispute',
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
        mustChangePassword: false,
        passwordHash: await hashPassword('Staff@123'),
      },
    });
    staffId = staff.id;

    const customer = await prisma.customer.create({
      data: {
        phone: `0913${uniqueSuffix}`,
        displayName: 'Test Customer Dispute',
      },
    });
    customerId = customer.id;
    customerToken = await signJwt(
      {
        sub: customer.id,
        role: 'customer',
        displayName: customer.displayName,
        phone: customer.phone,
      },
      ENV.AUTH_SECRET
    );

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: '100 Cầu Giấy, Hà Nội',
        dropoffAddress: '200 Giải Phóng, Hà Nội',
        preferredTime: new Date(),
        status: BookingStatus.CONVERTED,
        completeness: BookingCompleteness.COMPLETE,
        estimatedVolume: 2.5,
        estimatedPrice: 500000,
        assignedCoordinatorId: coordinatorId,
      },
    });
    bookingId = booking.id;

    const expiredAt = new Date(Date.now() - 72 * 60 * 60 * 1000);
    const job = await prisma.job.create({
      data: {
        bookingId,
        assignedStaffId: staffId,
        scheduledAt: expiredAt,
        status: JobStatus.COMPLETED,
        completedAt: expiredAt,
      },
    });
    jobId = job.id;

    const item = await prisma.item.create({
      data: {
        jobId,
        name: 'Tủ lạnh mini',
        quantity: 1,
      },
    });
    itemId = item.id;

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await prisma.jobDispute.deleteMany({ where: { jobId } });
    await prisma.item.deleteMany({ where: { jobId } });
    await prisma.job.deleteMany({ where: { id: jobId } });
    await prisma.booking.deleteMany({ where: { id: bookingId } });
    await prisma.notification.deleteMany({
      where: { recipientId: { in: [coordinatorId, customerId] } },
    });
    await prisma.chatRoom.deleteMany({ where: { customerId } });
    await prisma.staff.deleteMany({ where: { id: { in: [coordinatorId, staffId] } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('opens dispute from COMPLETED, blocks auto-confirm, resolves with compensation, and finalizes job', async () => {
    // 1. Customer opens dispute on COMPLETED job
    const createRes = await jsonRequest(baseUrl, `/api/jobs/${jobId}/disputes`, {
      method: 'POST',
      token: customerToken,
      body: {
        category: DisputeCategory.DAMAGED_ITEM,
        title: 'Tủ lạnh bị móp góc khi giao',
        description: 'Góc dưới bên phải của tủ lạnh bị móp sau khi hạ xuống xe.',
        itemId,
        claimedAmount: 300000,
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.jobStatus, JobStatus.DISPUTED);
    assert.equal(createRes.body.data.dispute.status, DisputeStatus.OPEN);
    assert.equal(createRes.body.data.dispute.claimedAmount, 300000);
    const disputeId = createRes.body.data.dispute.id as string;

    // 2. Cron auto-confirm must NOT transition DISPUTED job
    await autoConfirmExpiredCompletedJobs(new Date(), 48);
    const jobAfterCron = await prisma.job.findUnique({ where: { id: jobId } });
    assert.equal(jobAfterCron?.status, JobStatus.DISPUTED);

    // 3. Coordinator cannot finalize while dispute is still OPEN
    const blockedFinalizeRes = await jsonRequest(
      baseUrl,
      `/api/jobs/${jobId}/disputes/finalize`,
      {
        method: 'POST',
        token: coordinatorToken,
        body: { targetStatus: JobStatus.CLIENT_CONFIRMED },
      }
    );
    assert.equal(blockedFinalizeRes.status, 409);

    // 4. Coordinator resolves dispute with approved compensation
    const resolveRes = await jsonRequest(
      baseUrl,
      `/api/jobs/${jobId}/disputes/${disputeId}/resolve`,
      {
        method: 'PATCH',
        token: coordinatorToken,
        body: {
          status: DisputeStatus.RESOLVED_COMPENSATED,
          approvedCompensationAmount: 200000,
          resolutionNote: 'Xác nhận móp nhẹ góc tủ, duyệt bồi thường 200.000đ.',
        },
      }
    );
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.data.status, DisputeStatus.RESOLVED_COMPENSATED);
    assert.equal(resolveRes.body.data.approvedCompensationAmount, 200000);

    // 5. Coordinator finalizes DISPUTED -> CLIENT_CONFIRMED
    const finalizeRes = await jsonRequest(
      baseUrl,
      `/api/jobs/${jobId}/disputes/finalize`,
      {
        method: 'POST',
        token: coordinatorToken,
        body: { targetStatus: JobStatus.CLIENT_CONFIRMED },
      }
    );
    assert.equal(finalizeRes.status, 200);
    assert.equal(finalizeRes.body.data.status, JobStatus.CLIENT_CONFIRMED);

    // 6. Customer cannot open new dispute after CLIENT_CONFIRMED
    const lateDisputeRes = await jsonRequest(baseUrl, `/api/jobs/${jobId}/disputes`, {
      method: 'POST',
      token: customerToken,
      body: {
        category: DisputeCategory.OTHER,
        title: 'Khiếu nại muộn sau xác nhận',
        description: 'Thử mở khiếu nại sau khi đơn đã xác nhận.',
      },
    });
    assert.equal(lateDisputeRes.status, 409);
  });
});
