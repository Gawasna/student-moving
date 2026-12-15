import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  BookingCompleteness,
  BookingStatus,
  EndpointPresence,
  EvidenceType,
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

describe('Customer Presence Matrix & Ride-Along Flow', () => {
  let server: http.Server;
  let baseUrl: string;
  let customerId: string;
  let coordinatorId: string;
  let staffId: string;
  let customerToken: string;
  let coordinatorToken: string;
  let staffToken: string;
  const createdBookingIds: string[] = [];

  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const passwordHash = await hashPassword('Secret123!');
    const customer = await prisma.customer.create({
      data: {
        phone: `098${suffix.slice(-7)}`,
        displayName: 'Presence Test Customer',
        passwordHash,
      },
    });
    customerId = customer.id;

    const coordinator = await prisma.staff.create({
      data: {
        phone: `097${suffix.slice(-7)}`,
        displayName: 'Presence Test Coordinator',
        role: StaffRole.COORDINATOR,
        status: StaffStatus.ACTIVE,
        passwordHash,
      },
    });
    coordinatorId = coordinator.id;

    const staff = await prisma.staff.create({
      data: {
        phone: `096${suffix.slice(-7)}`,
        displayName: 'Presence Test Staff',
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
        passwordHash,
      },
    });
    staffId = staff.id;

    customerToken = await signJwt(
      { sub: customer.id, phone: customer.phone, displayName: customer.displayName, role: 'customer' },
      ENV.AUTH_SECRET
    );
    coordinatorToken = await signJwt(
      { sub: coordinator.id, phone: coordinator.phone, displayName: coordinator.displayName, role: 'coordinator' },
      ENV.AUTH_SECRET
    );
    staffToken = await signJwt(
      { sub: staff.id, phone: staff.phone, displayName: staff.displayName, role: 'staff' },
      ENV.AUTH_SECRET
    );
  });

  after(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.job.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    await prisma.notification.deleteMany({ where: { recipientId: { in: [customerId, coordinatorId, staffId] } } });
    await prisma.chatRoom.deleteMany({ where: { customerId } });
    await prisma.staff.deleteMany({ where: { id: { in: [coordinatorId, staffId] } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects REPRESENTATIVE presence without contact details', async () => {
    const preferredTime = new Date(Date.now() + 4 * 3600_000).toISOString();
    const res = await jsonRequest(baseUrl, '/api/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        pickupAddress: '12 Nguyen Luong Bang, Lien Chieu, Da Nang',
        dropoffAddress: '45 Le Duan, Hai Chau, Da Nang',
        estimatedVolume: 1.5,
        preferredTime,
        pickupPresence: EndpointPresence.REPRESENTATIVE,
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('creates booking with presence matrix + rideAlong, enforces pickup & delivery photo gates, and allows signature-free completion when UNATTENDED', async () => {
    const preferredTime = new Date(Date.now() + 4 * 3600_000).toISOString();
    const createRes = await jsonRequest(baseUrl, '/api/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        pickupAddress: '12 Nguyen Luong Bang, Lien Chieu, Da Nang',
        dropoffAddress: '45 Le Duan, Hai Chau, Da Nang',
        estimatedVolume: 1.5,
        preferredTime,
        pickupPresence: EndpointPresence.UNATTENDED,
        dropoffPresence: EndpointPresence.REPRESENTATIVE,
        dropoffContact: { name: 'Nguoi Nha A', phone: '0905123456' },
        rideAlong: true,
      },
    });
    assert.equal(createRes.status, 201);
    const bookingId = createRes.body.data.id as string;
    createdBookingIds.push(bookingId);
    assert.equal(createRes.body.data.pickupPresence, EndpointPresence.UNATTENDED);
    assert.equal(createRes.body.data.dropoffPresence, EndpointPresence.REPRESENTATIVE);
    assert.equal(createRes.body.data.dropoffContact.name, 'Nguoi Nha A');
    assert.equal(createRes.body.data.rideAlong, true);

    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        completeness: BookingCompleteness.COMPLETE,
        status: BookingStatus.CONVERTED,
      },
    });

    const job = await prisma.job.create({
      data: {
        bookingId,
        assignedStaffId: staffId,
        scheduledAt: new Date(preferredTime),
        status: JobStatus.PICKUP_COMPLETED,
      },
    });
    await prisma.jobAssignment.create({
      data: { jobId: job.id, staffId },
    });

    // 1. UNATTENDED pickup blocks IN_TRANSIT without PICKUP/DAMAGE evidence
    const blockedTransit = await jsonRequest(baseUrl, `/api/jobs/${job.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: JobStatus.IN_TRANSIT },
    });
    assert.equal(blockedTransit.status, 400);

    // Add PICKUP evidence -> IN_TRANSIT succeeds
    await prisma.evidence.create({
      data: {
        jobId: job.id,
        capturedByStaffId: staffId,
        type: EvidenceType.PICKUP,
        storageKey: `evidences/${job.id}/pickup.jpg`,
        mimeType: 'image/jpeg',
        fileSize: BigInt(1024),
      },
    });
    const okTransit = await jsonRequest(baseUrl, `/api/jobs/${job.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: JobStatus.IN_TRANSIT },
    });
    assert.equal(okTransit.status, 200);

    // Move to DELIVERY_INSPECTION
    const arriveRes = await jsonRequest(baseUrl, `/api/jobs/${job.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: JobStatus.DELIVERY_INSPECTION },
    });
    assert.equal(arriveRes.status, 200);

    // 2. Coordinator switches dropoffPresence to UNATTENDED mid-job
    const patchDropoff = await jsonRequest(baseUrl, `/api/bookings/${bookingId}/dropoff-presence`, {
      method: 'PATCH',
      token: coordinatorToken,
      body: { dropoffPresence: EndpointPresence.UNATTENDED },
    });
    assert.equal(patchDropoff.status, 200);
    assert.equal(patchDropoff.body.data.dropoffPresence, EndpointPresence.UNATTENDED);

    // 3. UNATTENDED dropoff blocks completion without DELIVERY evidence
    const blockedComplete = await jsonRequest(baseUrl, `/api/jobs/${job.id}/complete`, {
      method: 'POST',
      token: staffToken,
      body: {
        confirmedByName: 'Presence Test Staff',
        confirmedAt: new Date().toISOString(),
      },
    });
    assert.equal(blockedComplete.status, 400);

    // Add DELIVERY evidence -> completes without signature
    await prisma.evidence.create({
      data: {
        jobId: job.id,
        capturedByStaffId: staffId,
        type: EvidenceType.DELIVERY,
        storageKey: `evidences/${job.id}/delivery.jpg`,
        mimeType: 'image/jpeg',
        fileSize: BigInt(2048),
      },
    });
    const okComplete = await jsonRequest(baseUrl, `/api/jobs/${job.id}/complete`, {
      method: 'POST',
      token: staffToken,
      body: {
        confirmedByName: 'Presence Test Staff',
        confirmedAt: new Date().toISOString(),
        note: 'Left at room door',
      },
    });
    assert.equal(okComplete.status, 200);
    assert.equal(okComplete.body.data.job.status, JobStatus.COMPLETED);
    assert.equal(okComplete.body.data.completionReceipt.signature, null);
  });
});
