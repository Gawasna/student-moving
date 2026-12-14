import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  BookingCompleteness,
  BookingStatus,
  JobIncidentStatus,
  JobStatus,
  StaffRole,
  StaffStatus,
  hashPassword,
  signJwt,
} from '@student-moving/shared';
import { createApp } from '../src/app';
import { ENV } from '../src/config/env';
import { prisma } from '../src/db/prisma';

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

describe('Staff Onboarding, Incident Locking & Reassign Flow', () => {
  let server: http.Server;
  let baseUrl: string;
  let coordinatorId: string;
  let coordinatorToken: string;
  let customerId: string;
  let staffBId: string;
  let staffBToken: string;
  let createdStaffId: string | null = null;
  let createdBookingId: string | null = null;
  let createdJobId: string | null = null;

  const uniqueSuffix = Date.now().toString().slice(-6);
  const newStaffPhone = `0987${uniqueSuffix}`;

  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const coord = await prisma.staff.create({
      data: {
        phone: `0901${uniqueSuffix}`,
        displayName: 'Test Coordinator D',
        role: StaffRole.COORDINATOR,
        status: StaffStatus.ACTIVE,
        mustChangePassword: false,
        passwordHash: await hashPassword('Coord@123'),
      },
    });
    coordinatorId = coord.id;
    coordinatorToken = await signJwt(
      { sub: coord.id, phone: coord.phone, role: 'coordinator' },
      ENV.AUTH_SECRET
    );

    const staffB = await prisma.staff.create({
      data: {
        phone: `0902${uniqueSuffix}`,
        displayName: 'Test Staff B',
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
        mustChangePassword: false,
        passwordHash: await hashPassword('StaffB@123'),
      },
    });
    staffBId = staffB.id;
    staffBToken = await signJwt(
      { sub: staffB.id, phone: staffB.phone, role: 'staff' },
      ENV.AUTH_SECRET
    );

    const customer = await prisma.customer.create({
      data: {
        phone: `0903${uniqueSuffix}`,
        displayName: 'Test Customer D',
      },
    });
    customerId = customer.id;
  });

  after(async () => {
    if (createdBookingId) {
      const jobsForBooking = await prisma.job.findMany({
        where: { bookingId: createdBookingId },
        select: { id: true },
      });
      const jobIds = jobsForBooking.map((j) => j.id);
      if (jobIds.length > 0) {
        await prisma.jobIncident.deleteMany({ where: { jobId: { in: jobIds } } });
        await prisma.jobAssignment.deleteMany({ where: { jobId: { in: jobIds } } });
        await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
      }
      await prisma.booking.deleteMany({ where: { id: createdBookingId } });
    }
    if (createdStaffId) {
      await prisma.notification.deleteMany({ where: { recipientId: createdStaffId } });
      await prisma.authSession.deleteMany({ where: { actorId: createdStaffId } });
      await prisma.staff.deleteMany({ where: { id: createdStaffId } });
    }
    await prisma.notification.deleteMany({ where: { recipientId: coordinatorId } });
    await prisma.chatRoom.deleteMany({ where: { customerId } });
    await prisma.staff.deleteMany({ where: { id: { in: [coordinatorId, staffBId] } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces first-login password change and blocks business APIs with 403 until changed and re-logged in', async () => {
    const createRes = await jsonRequest(baseUrl, '/api/staff', {
      method: 'POST',
      token: coordinatorToken,
      body: {
        phone: newStaffPhone,
        displayName: 'New Field Staff',
        initialPassword: 'TempPassword1',
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.mustChangePassword, true);
    createdStaffId = createRes.body.data.id;

    const loginRes = await jsonRequest(baseUrl, '/api/auth/staff/login', {
      method: 'POST',
      body: { phone: newStaffPhone, password: 'TempPassword1', intendedRole: 'staff' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.mustChangePassword, true);
    const tempToken = loginRes.body.data.token as string;

    // Business API must return 403 PASSWORD_CHANGE_REQUIRED
    const jobsBlockedRes = await jsonRequest(baseUrl, '/api/jobs', { token: tempToken });
    assert.equal(jobsBlockedRes.status, 403);
    assert.equal(jobsBlockedRes.body.error.code, 'PASSWORD_CHANGE_REQUIRED');

    // Change password
    const changeRes = await jsonRequest(baseUrl, '/api/auth/staff/change-password', {
      method: 'POST',
      token: tempToken,
      body: { currentPassword: 'TempPassword1', newPassword: 'NewStrongPassword1' },
    });
    assert.equal(changeRes.status, 200);
    assert.equal(changeRes.body.data.requiresRelogin, true);

    // Old session token is revoked
    const oldTokenCheck = await jsonRequest(baseUrl, '/api/jobs', { token: tempToken });
    assert.equal(oldTokenCheck.status, 401);

    // Re-login with new password
    const reloginRes = await jsonRequest(baseUrl, '/api/auth/staff/login', {
      method: 'POST',
      body: { phone: newStaffPhone, password: 'NewStrongPassword1', intendedRole: 'staff' },
    });
    assert.equal(reloginRes.status, 200);
    assert.equal(reloginRes.body.data.user.mustChangePassword, false);

    const jobsAllowedRes = await jsonRequest(baseUrl, '/api/jobs', {
      token: reloginRes.body.data.token,
    });
    assert.equal(jobsAllowedRes.status, 200);
  });

  it('locks job progress on staff incident report, forbids staff self-abandon, and resolves incident on coordinator reassign', async () => {
    assert.ok(createdStaffId, 'createdStaffId must exist from previous test');
    const staffAToken = await signJwt(
      { sub: createdStaffId, phone: newStaffPhone, role: 'staff' },
      ENV.AUTH_SECRET
    );

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: 'KTX Khu A',
        dropoffAddress: 'Quan 10',
        estimatedVolume: 2,
        preferredTime: new Date(Date.now() + 3600_000),
        status: BookingStatus.CONFIRMED,
        completeness: BookingCompleteness.COMPLETE,
        assignedCoordinatorId: coordinatorId,
      },
    });
    createdBookingId = booking.id;

    const dispatchRes = await jsonRequest(baseUrl, `/api/bookings/${booking.id}/dispatch`, {
      method: 'POST',
      token: coordinatorToken,
      body: { staffIds: [createdStaffId] },
    });
    assert.equal(dispatchRes.status, 201);
    createdJobId = dispatchRes.body.data.job?.id ?? dispatchRes.body.data.id;
    assert.ok(createdJobId, 'dispatched job id must exist');

    // Staff cannot self-abandon
    const staffAbandonRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/status`, {
      method: 'PATCH',
      token: staffAToken,
      body: { status: JobStatus.ABANDONED, abandonedReason: 'Staff trying to abandon' },
    });
    assert.equal(staffAbandonRes.status, 400);

    // Staff reports incident
    const incidentRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/incidents`, {
      method: 'POST',
      token: staffAToken,
      body: { reason: 'Xe thủng lốp', note: 'Đang ở xa lộ Hà Nội' },
    });
    assert.equal(incidentRes.status, 201);
    assert.equal(incidentRes.body.data.status, JobIncidentStatus.OPEN);

    // Progress is locked while incident is OPEN
    const lockedCheckinRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/check-in`, {
      method: 'POST',
      token: staffAToken,
      body: {},
    });
    assert.equal(lockedCheckinRes.status, 409);
    assert.equal(lockedCheckinRes.body.error.code, 'JOB_INCIDENT_LOCKED');

    const lockedCreateItemRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/items`, {
      method: 'POST',
      token: staffAToken,
      body: { name: 'Tủ lạnh mini', quantity: 1 },
    });
    assert.equal(lockedCreateItemRes.status, 409);
    assert.equal(lockedCreateItemRes.body.error.code, 'JOB_INCIDENT_LOCKED');

    const lockedEvidenceRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/evidences`, {
      method: 'POST',
      token: staffAToken,
      body: {
        type: 'OTHER',
        storageKey: `evidences/${createdJobId}/test-locked.jpg`,
        mimeType: 'image/jpeg',
        fileSize: 1024,
      },
    });
    assert.equal(lockedEvidenceRes.status, 409);
    assert.equal(lockedEvidenceRes.body.error.code, 'JOB_INCIDENT_LOCKED');

    // Coordinator reassigns to Staff B -> resolves OPEN incident
    const reassignRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/assign`, {
      method: 'PATCH',
      token: coordinatorToken,
      body: { staffIds: [staffBId] },
    });
    assert.equal(reassignRes.status, 200);

    const incidentHistoryRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/incidents`, {
      token: coordinatorToken,
    });
    assert.equal(incidentHistoryRes.status, 200);
    assert.equal(incidentHistoryRes.body.data[0].status, JobIncidentStatus.RESOLVED_REASSIGNED);

    // Old staff A loses write access
    const oldStaffCheckin = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/check-in`, {
      method: 'POST',
      token: staffAToken,
      body: {},
    });
    assert.equal(oldStaffCheckin.status, 403);

    // New staff B can proceed
    const newStaffCheckin = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/check-in`, {
      method: 'POST',
      token: staffBToken,
      body: {},
    });
    assert.equal(newStaffCheckin.status, 200);

    // Staff B creates item & tests PriceAdjustment approval guard
    const staffBItemRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/items`, {
      method: 'POST',
      token: staffBToken,
      body: { name: 'Bàn học gỗ', quantity: 1 },
    });
    assert.equal(staffBItemRes.status, 201);
    const createdItemId = staffBItemRes.body.data.id as string;

    const createAdjRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/adjustments`, {
      method: 'POST',
      token: staffBToken,
      body: { category: 'BULKY_ITEM', amountVnd: 50000, reason: 'Phát sinh thêm bàn học' },
    });
    assert.equal(createAdjRes.status, 201);
    const adjId = createAdjRes.body.data.adjustments[0].id as string;

    const selfApproveAdjRes = await jsonRequest(
      baseUrl,
      `/api/jobs/${createdJobId}/adjustments/${adjId}`,
      {
        method: 'PATCH',
        token: staffBToken,
        body: { status: 'APPROVED' },
      }
    );
    assert.equal(selfApproveAdjRes.status, 403);

    // Staff B reports second incident -> update/delete/inspect item are also locked
    const secondIncidentRes = await jsonRequest(baseUrl, `/api/jobs/${createdJobId}/incidents`, {
      method: 'POST',
      token: staffBToken,
      body: { reason: 'Hỏng phanh xe' },
    });
    assert.equal(secondIncidentRes.status, 201);

    const lockedUpdateItem = await jsonRequest(baseUrl, `/api/items/${createdItemId}`, {
      method: 'PATCH',
      token: staffBToken,
      body: { quantity: 2 },
    });
    assert.equal(lockedUpdateItem.status, 409);
    assert.equal(lockedUpdateItem.body.error.code, 'JOB_INCIDENT_LOCKED');

    const lockedInspectItem = await jsonRequest(baseUrl, `/api/items/${createdItemId}/inspections`, {
      method: 'POST',
      token: staffBToken,
      body: { checkpoint: 'PICKUP', condition: 'GOOD', quantity: 1 },
    });
    assert.equal(lockedInspectItem.status, 409);
    assert.equal(lockedInspectItem.body.error.code, 'JOB_INCIDENT_LOCKED');

    const lockedDeleteItem = await jsonRequest(baseUrl, `/api/items/${createdItemId}`, {
      method: 'DELETE',
      token: staffBToken,
    });
    assert.equal(lockedDeleteItem.status, 409);
    assert.equal(lockedDeleteItem.body.error.code, 'JOB_INCIDENT_LOCKED');
  });
});
