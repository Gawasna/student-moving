import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { BookingStatus, JobStatus, signJwt, StaffRole, StaffStatus } from '@student-moving/shared';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';

describe('API Integration: Coordinator Ownership, Multi-Staff JobAssignment & Schedule Conflict', () => {
  let server: http.Server;
  let baseUrl: string;

  let coordAToken: string;
  let coordBToken: string;
  let staff1Token: string;
  let staff2Token: string;

  let coordAId: string;
  let coordBId: string;
  let staff1Id: string;
  let staff2Id: string;
  let customerId: string;

  const createdBookingIds: string[] = [];
  const createdJobIds: string[] = [];
  const ts = `${Date.now().toString().slice(-6)}9`;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const [customer, coordA, coordB, staff1, staff2] = await Promise.all([
      prisma.customer.create({
        data: { phone: `081${ts}`, displayName: 'Ownership Test Customer' },
      }),
      prisma.staff.create({
        data: {
          phone: `082${ts}`,
          displayName: 'Coordinator A',
          role: StaffRole.COORDINATOR,
          status: StaffStatus.ACTIVE,
        },
      }),
      prisma.staff.create({
        data: {
          phone: `083${ts}`,
          displayName: 'Coordinator B',
          role: StaffRole.COORDINATOR,
          status: StaffStatus.ACTIVE,
        },
      }),
      prisma.staff.create({
        data: {
          phone: `084${ts}`,
          displayName: 'Multi Staff 1',
          role: StaffRole.STAFF,
          status: StaffStatus.ACTIVE,
        },
      }),
      prisma.staff.create({
        data: {
          phone: `085${ts}`,
          displayName: 'Multi Staff 2',
          role: StaffRole.STAFF,
          status: StaffStatus.ACTIVE,
        },
      }),
    ]);

    customerId = customer.id;
    coordAId = coordA.id;
    coordBId = coordB.id;
    staff1Id = staff1.id;
    staff2Id = staff2.id;

    coordAToken = await signJwt(
      { sub: coordA.id, role: 'coordinator' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    coordBToken = await signJwt(
      { sub: coordB.id, role: 'coordinator' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    staff1Token = await signJwt(
      { sub: staff1.id, role: 'staff' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    staff2Token = await signJwt(
      { sub: staff2.id, role: 'staff' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
  });

  after(async () => {
    if (createdJobIds.length > 0) {
      await prisma.item.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.jobAssignment.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    const room = await prisma.chatRoom.findUnique({ where: { customerId } });
    if (room) {
      await prisma.roomMembership.deleteMany({ where: { roomId: room.id } });
      await prisma.chatMessage.deleteMany({ where: { roomId: room.id } });
      await prisma.coordinatorAssignment.deleteMany({ where: { roomId: room.id } });
      await prisma.chatRoom.delete({ where: { id: room.id } });
    }
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.staff.deleteMany({
      where: { id: { in: [coordAId, coordBId, staff1Id, staff2Id] } },
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces Shared Visibility for GET, atomic claim, and exclusive mutations for Coordinator A vs B', async () => {
    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: '100 Nguyen Luong Bang, Lien Chieu, Da Nang',
        dropoffAddress: '200 Dien Bien Phu, Thanh Khe, Da Nang',
        estimatedVolume: 3,
        preferredTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: BookingStatus.CREATED,
      },
    });
    createdBookingIds.push(booking.id);

    // Both coordinators can read list & detail (Shared Visibility)
    const [listResB, detailResB] = await Promise.all([
      fetch(`${baseUrl}/api/bookings?customerId=${customerId}`, {
        headers: { Authorization: `Bearer ${coordBToken}` },
      }),
      fetch(`${baseUrl}/api/bookings/${booking.id}`, {
        headers: { Authorization: `Bearer ${coordBToken}` },
      }),
    ]);
    assert.equal(listResB.status, 200);
    assert.equal(detailResB.status, 200);

    // Concurrent claim on unclaimed booking -> only one wins
    const [claimA, claimB] = await Promise.all([
      fetch(`${baseUrl}/api/bookings/${booking.id}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${coordAToken}` },
      }),
      fetch(`${baseUrl}/api/bookings/${booking.id}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${coordBToken}` },
      }),
    ]);
    const statuses = [claimA.status, claimB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const winnerToken = claimA.status === 200 ? coordAToken : coordBToken;
    const loserToken = claimA.status === 200 ? coordBToken : coordAToken;

    // Loser coordinator is blocked from pricing, document, confirm, dispatch, and cancel
    const pricingByLoser = await fetch(`${baseUrl}/api/bookings/${booking.id}/pricing`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({ mode: 'MANUAL_OVERRIDE', finalPrice: 350000 }),
    });
    assert.equal(pricingByLoser.status, 403);

    const docByLoser = await fetch(`${baseUrl}/api/bookings/${booking.id}/document`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({ customerNote: 'Unauthorized edit' }),
    });
    assert.equal(docByLoser.status, 403);

    const confirmByLoser = await fetch(`${baseUrl}/api/bookings/${booking.id}/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(confirmByLoser.status, 403);

    const dispatchByLoser = await fetch(`${baseUrl}/api/bookings/${booking.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({ staffIds: [staff1Id] }),
    });
    assert.equal(dispatchByLoser.status, 403);

    const cancelByLoser = await fetch(`${baseUrl}/api/bookings/${booking.id}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({ reason: 'Unauthorized cancel reason' }),
    });
    assert.equal(cancelByLoser.status, 403);

    // Winner coordinator can update pricing and cancel
    const pricingByWinner = await fetch(`${baseUrl}/api/bookings/${booking.id}/pricing`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${winnerToken}`,
      },
      body: JSON.stringify({ mode: 'MANUAL_OVERRIDE', finalPrice: 380000 }),
    });
    assert.equal(pricingByWinner.status, 200);
  });

  it('requires 1 + laborHelperCount staff on dispatch and grants equal job access to all assigned staff', async () => {
    const scheduledAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const booking = await prisma.booking.create({
      data: {
        customerId,
        assignedCoordinatorId: coordAId,
        pickupAddress: '10 Le Duan, Hai Chau, Da Nang',
        dropoffAddress: '50 Ngu Hanh Son, Da Nang',
        estimatedVolume: 6,
        laborHelperCount: 1, // Requires 1 + 1 = 2 staff
        preferredTime: scheduledAt,
        status: BookingStatus.CONFIRMED,
      },
    });
    createdBookingIds.push(booking.id);

    // Providing only 1 staff must fail with 400
    const underStaffRes = await fetch(`${baseUrl}/api/bookings/${booking.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordAToken}`,
      },
      body: JSON.stringify({ staffIds: [staff1Id] }),
    });
    assert.equal(underStaffRes.status, 400);

    // Providing 2 staff succeeds
    const dispatchRes = await fetch(`${baseUrl}/api/bookings/${booking.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordAToken}`,
      },
      body: JSON.stringify({ staffIds: [staff1Id, staff2Id] }),
    });
    assert.equal(dispatchRes.status, 201);
    const dispatchJson = (await dispatchRes.json()) as {
      data: { job: { id: string; assignedStaffIds: string[] } };
    };
    const jobId = dispatchJson.data.job.id;
    createdJobIds.push(jobId);
    assert.equal(dispatchJson.data.job.assignedStaffIds.length, 2);
    assert.ok(dispatchJson.data.job.assignedStaffIds.includes(staff1Id));
    assert.ok(dispatchJson.data.job.assignedStaffIds.includes(staff2Id));

    // Both staff1 and staff2 can view the job and add items equally
    const [jobsRes2, itemRes1, itemRes2] = await Promise.all([
      fetch(`${baseUrl}/api/jobs/${jobId}`, {
        headers: { Authorization: `Bearer ${staff2Token}` },
      }),
      fetch(`${baseUrl}/api/jobs/${jobId}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staff1Token}`,
        },
        body: JSON.stringify({ name: 'Tu lanh', quantity: 1 }),
      }),
      fetch(`${baseUrl}/api/jobs/${jobId}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staff2Token}`,
        },
        body: JSON.stringify({ name: 'May giat', quantity: 1 }),
      }),
    ]);
    assert.equal(jobsRes2.status, 200);
    assert.equal(itemRes1.status, 201);
    assert.equal(itemRes2.status, 201);
  });

  it('blocks overlapping schedule (±4h) for the same staff even under concurrent dispatch', async () => {
    const baseTime = new Date(Date.now() + 96 * 60 * 60 * 1000);
    const [b1, b2, b3] = await Promise.all([
      prisma.booking.create({
        data: {
          customerId,
          assignedCoordinatorId: coordAId,
          pickupAddress: '12 Nguyen Van Linh, Da Nang',
          dropoffAddress: '34 Tran Phu, Da Nang',
          estimatedVolume: 2,
          laborHelperCount: 0,
          preferredTime: baseTime,
          status: BookingStatus.CONFIRMED,
        },
      }),
      prisma.booking.create({
        data: {
          customerId,
          assignedCoordinatorId: coordBId,
          pickupAddress: '99 Ton Duc Thang, Da Nang',
          dropoffAddress: '88 Pham Hung, Da Nang',
          estimatedVolume: 2,
          laborHelperCount: 0,
          preferredTime: new Date(baseTime.getTime() + 2 * 60 * 60 * 1000), // +2h -> conflict
          status: BookingStatus.CONFIRMED,
        },
      }),
      prisma.booking.create({
        data: {
          customerId,
          assignedCoordinatorId: coordAId,
          pickupAddress: '11 Hoang Dieu, Da Nang',
          dropoffAddress: '22 Ong Ich Khiem, Da Nang',
          estimatedVolume: 2,
          laborHelperCount: 0,
          preferredTime: new Date(baseTime.getTime() + 5 * 60 * 60 * 1000), // +5h -> allowed
          status: BookingStatus.CONFIRMED,
        },
      }),
    ]);
    createdBookingIds.push(b1.id, b2.id, b3.id);

    // Concurrent dispatch for overlapping jobs b1 and b2 on staff1
    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/bookings/${b1.id}/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${coordAToken}`,
        },
        body: JSON.stringify({ staffIds: [staff1Id] }),
      }),
      fetch(`${baseUrl}/api/bookings/${b2.id}/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${coordBToken}`,
        },
        body: JSON.stringify({ staffIds: [staff1Id] }),
      }),
    ]);

    const codes = [res1.status, res2.status].sort();
    assert.deepEqual(codes, [201, 409]);

    for (const r of [res1, res2]) {
      if (r.status === 201) {
        const j = (await r.json()) as { data: { job: { id: string } } };
        createdJobIds.push(j.data.job.id);
      } else {
        const err = (await r.json()) as { error: { code: string } };
        assert.equal(err.error.code, 'STAFF_SCHEDULE_CONFLICT');
      }
    }

    // Non-overlapping job (+5h) succeeds
    const res3 = await fetch(`${baseUrl}/api/bookings/${b3.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordAToken}`,
      },
      body: JSON.stringify({ staffIds: [staff1Id] }),
    });
    assert.equal(res3.status, 201);
    const j3 = (await res3.json()) as { data: { job: { id: string } } };
    createdJobIds.push(j3.data.job.id);
  });
});
