import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { BookingStatus, JobStatus, signJwt, StaffRole, StaffStatus } from '@student-moving/shared';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';

describe('API Integration: Dispatch & Booking-to-Job Conversion', () => {
  let server: http.Server;
  let baseUrl: string;
  let coordinatorToken: string;
  let staffToken: string;

  let customerId: string;
  let coordinatorId: string;
  let activeStaffId: string;
  let inactiveStaffId: string;
  let createdBookingId: string;
  let createdUnconfirmedBookingId: string;
  let createdJobId: string | null = null;

  const ts = Date.now().toString().slice(-6);

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const customer = await prisma.customer.create({
      data: {
        phone: `0911${ts}`,
        displayName: 'Dispatch Test Customer',
      },
    });
    customerId = customer.id;

    const coordinator = await prisma.staff.create({
      data: {
        phone: `0922${ts}`,
        displayName: 'Dispatch Test Coordinator',
        role: StaffRole.COORDINATOR,
        status: StaffStatus.ACTIVE,
      },
    });
    coordinatorId = coordinator.id;

    const activeStaff = await prisma.staff.create({
      data: {
        phone: `0933${ts}`,
        displayName: 'Dispatch Active Staff',
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
      },
    });
    activeStaffId = activeStaff.id;

    const inactiveStaff = await prisma.staff.create({
      data: {
        phone: `0944${ts}`,
        displayName: 'Dispatch Inactive Staff',
        role: StaffRole.STAFF,
        status: StaffStatus.INACTIVE,
      },
    });
    inactiveStaffId = inactiveStaff.id;

    coordinatorToken = await signJwt({ sub: coordinatorId, role: 'coordinator' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });
    staffToken = await signJwt({ sub: activeStaffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });

    const room = await prisma.chatRoom.create({
      data: {
        customerId,
        roomType: 'CUSTOMER_SUPPORT',
        status: 'OPEN',
      },
    });
    await prisma.coordinatorAssignment.create({
      data: {
        roomId: room.id,
        coordinatorId,
        status: 'ACTIVE',
        claimedAt: new Date(),
      },
    });

    const futureTime = new Date(Date.now() + 4 * 60 * 60 * 1000);
    const confirmedCandidate = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: '12 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
        dropoffAddress: '88 Lê Duẩn, Hải Châu, Đà Nẵng',
        estimatedVolume: 3.5,
        preferredTime: futureTime,
        estimatedPrice: 250000,
        status: BookingStatus.CREATED,
      },
    });
    createdBookingId = confirmedCandidate.id;

    const unconfirmed = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: '20 Trần Phú, Hải Châu, Đà Nẵng',
        dropoffAddress: '30 Bạch Đằng, Hải Châu, Đà Nẵng',
        estimatedVolume: 2.0,
        preferredTime: futureTime,
        status: BookingStatus.CREATED,
      },
    });
    createdUnconfirmedBookingId = unconfirmed.id;
  });

  after(async () => {
    const room = await prisma.chatRoom.findUnique({ where: { customerId } });
    if (room) {
      await prisma.chatMessage.deleteMany({ where: { roomId: room.id } });
      await prisma.roomMembership.deleteMany({ where: { roomId: room.id } });
      await prisma.coordinatorAssignment.deleteMany({ where: { roomId: room.id } });
      await prisma.chatRoom.delete({ where: { id: room.id } });
    }
    if (createdJobId) {
      await prisma.job.deleteMany({ where: { id: createdJobId } });
    }
    await prisma.booking.deleteMany({
      where: { id: { in: [createdBookingId, createdUnconfirmedBookingId] } },
    });
    await prisma.notification.deleteMany({
      where: { recipientId: { in: [customerId, coordinatorId, activeStaffId, inactiveStaffId] } },
    });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.staff.deleteMany({
      where: { id: { in: [coordinatorId, activeStaffId, inactiveStaffId] } },
    });
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('1. POST /api/bookings/:id/confirm locks finalPrice from estimatedPrice', async () => {
    const res = await fetch(`${baseUrl}/api/bookings/${createdBookingId}/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({}),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, BookingStatus.CONFIRMED);
    assert.equal(body.data.finalPrice, 250000);
  });

  it('2. GET /api/jobs/staff-candidates returns only ACTIVE STAFF and blocks non-coordinators', async () => {
    const forbiddenRes = await fetch(`${baseUrl}/api/jobs/staff-candidates`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(forbiddenRes.status, 403);

    const res = await fetch(`${baseUrl}/api/jobs/staff-candidates`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));

    const ids = body.data.map((s: any) => s.id);
    assert.ok(ids.includes(activeStaffId));
    assert.ok(!ids.includes(inactiveStaffId));
    assert.ok(!ids.includes(coordinatorId));
  });

  it('3. POST /api/bookings/:id/dispatch rejects unconfirmed booking and INACTIVE staff', async () => {
    const unconfirmedRes = await fetch(`${baseUrl}/api/bookings/${createdUnconfirmedBookingId}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId: activeStaffId }),
    });
    assert.equal(unconfirmedRes.status, 409);

    const inactiveRes = await fetch(`${baseUrl}/api/bookings/${createdBookingId}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId: inactiveStaffId }),
    });
    assert.equal(inactiveRes.status, 409);
    const inactiveBody = await inactiveRes.json();
    assert.equal(inactiveBody.error?.code, 'STAFF_INACTIVE');
  });

  it('4. POST /api/bookings/:id/dispatch creates ASSIGNED Job, converts Booking, and grants Staff chat access', async () => {
    const res = await fetch(`${baseUrl}/api/bookings/${createdBookingId}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId: activeStaffId }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.booking.status, BookingStatus.CONVERTED);
    assert.equal(body.data.job.status, JobStatus.ASSIGNED);
    assert.equal(body.data.job.assignedStaffId, activeStaffId);
    createdJobId = body.data.job.id;

    // Verify RoomMembership for Staff
    const staffMembership = await prisma.roomMembership.findFirst({
      where: {
        memberId: activeStaffId,
        jobId: createdJobId!,
      },
    });
    assert.ok(staffMembership);

    // Verify PATCH /api/jobs/:id/assign also rejects INACTIVE staff
    const reassignRes = await fetch(`${baseUrl}/api/jobs/${createdJobId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId: inactiveStaffId }),
    });
    assert.equal(reassignRes.status, 409);
  });

  it('5. PATCH /api/jobs/:id/assign rejects reassignment on terminal Job statuses', async () => {
    assert.ok(createdJobId);
    await prisma.job.update({
      where: { id: createdJobId! },
      data: { status: JobStatus.COMPLETED, completedAt: new Date() },
    });

    const res = await fetch(`${baseUrl}/api/jobs/${createdJobId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId: activeStaffId }),
    });

    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.error?.code, 'STATE_TRANSITION_ERROR');
  });
});
