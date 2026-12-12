import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';

describe('API Integration: Customer Auth & Bookings Tracking (TASK-SDLC-20261124-customer-a)', () => {
  let server: http.Server;
  let baseUrl: string;

  const uniqueSuffix = Date.now().toString().slice(-6);
  const phoneA = `0931${uniqueSuffix}`;
  const phoneB = `0932${uniqueSuffix}`;
  const staffPhone = `0933${uniqueSuffix}`;
  const passwordA = 'secretPass2026';
  const passwordB = 'secretPass2026';

  let tokenA = '';
  let customerAId = '';
  let tokenB = '';
  let customerBId = '';
  let staffId = '';
  let bookingCreatedId = '';
  let bookingConvertedId = '';
  let bookingCompletedId = '';
  let bookingBId = '';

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
      data: {
        phone: staffPhone,
        displayName: 'Tran Van Tai (Tai xe)',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    staffId = staff.id;
  });

  after(async () => {
    const bookingIds = [bookingCreatedId, bookingConvertedId, bookingCompletedId, bookingBId].filter(
      Boolean
    );
    if (bookingIds.length > 0) {
      const jobs = await prisma.job.findMany({
        where: { bookingId: { in: bookingIds } },
        select: { id: true },
      });
      const jobIds = jobs.map((j) => j.id);
      if (jobIds.length > 0) {
        const receipts = await prisma.completionReceipt.findMany({
          where: { jobId: { in: jobIds } },
          select: { id: true },
        });
        const receiptIds = receipts.map((r) => r.id);
        if (receiptIds.length > 0) {
          await prisma.signature.deleteMany({ where: { receiptId: { in: receiptIds } } });
          await prisma.completionReceipt.deleteMany({ where: { id: { in: receiptIds } } });
        }
        await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
      }
      await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }

    const customerIds = [customerAId, customerBId].filter(Boolean);
    if (customerIds.length > 0) {
      await prisma.booking.deleteMany({ where: { customerId: { in: customerIds } } });
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    }

    if (staffId) {
      await prisma.staff.delete({ where: { id: staffId } }).catch(() => {});
    }

    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('TC-AUTH-01/03: Customer signup persists passwordHash in DB, login succeeds and never returns passwordHash', async () => {
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: phoneA,
        displayName: 'Sinh Vien A',
        password: passwordA,
      }),
    });

    assert.equal(signupRes.status, 201);
    const signupJson = (await signupRes.json()) as any;
    assert.ok(signupJson.data?.token);
    assert.equal(signupJson.data?.customer?.phone, phoneA);
    assert.equal(signupJson.data?.customer?.passwordHash, undefined);
    tokenA = signupJson.data.token;
    customerAId = signupJson.data.customer.id;

    // Verify passwordHash is stored in Postgres
    const dbCust = await prisma.customer.findUnique({ where: { id: customerAId } });
    assert.ok(dbCust?.passwordHash, 'passwordHash must be persisted in database');
    assert.notEqual(dbCust?.passwordHash, passwordA);

    // Wrong password returns 401
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneA, password: 'wrongPassword' }),
    });
    assert.equal(badLoginRes.status, 401);

    // Correct password returns 200
    const goodLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneA, password: passwordA }),
    });
    assert.equal(goodLoginRes.status, 200);
    const loginJson = (await goodLoginRes.json()) as any;
    assert.ok(loginJson.data?.token);
    assert.equal(loginJson.data?.customer?.passwordHash, undefined);

    // Register Customer B
    const signupBRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: phoneB,
        displayName: 'Sinh Vien B',
        password: passwordB,
      }),
    });
    assert.equal(signupBRes.status, 201);
    const signupBJson = (await signupBRes.json()) as any;
    tokenB = signupBJson.data.token;
    customerBId = signupBJson.data.customer.id;
  });

  it('TC-BOOKING-01: GET /api/bookings enforces authentication and IDOR isolation', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/bookings`);
    assert.equal(unauthRes.status, 401);

    const futureTime = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();

    const createARes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        customerId: customerBId, // Attempted spoofing should be ignored in favor of JWT sub
        pickupAddress: 'KTX Khu Tay, Hoa Khanh, Lien Chieu, Da Nang',
        dropoffAddress: '45 Nguyen Van Linh, Hai Chau, Da Nang',
        estimatedVolume: 2.5,
        preferredTime: futureTime,
      }),
    });
    assert.equal(createARes.status, 201);
    const createAJson = (await createARes.json()) as any;
    bookingCreatedId = createAJson.data.id;
    assert.equal(createAJson.data.customerId, customerAId);

    const createBRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        pickupAddress: '100 Dien Bien Phu',
        dropoffAddress: '200 Xo Viet Nghe Tinh',
        estimatedVolume: 1.5,
        preferredTime: futureTime,
      }),
    });
    assert.equal(createBRes.status, 201);
    bookingBId = ((await createBRes.json()) as any).data.id;

    // Customer A querying with ?customerId=B must still only get A's bookings
    const listARes = await fetch(`${baseUrl}/api/bookings?customerId=${customerBId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listARes.status, 200);
    const listAJson = (await listARes.json()) as any;
    assert.ok(Array.isArray(listAJson.data));
    assert.ok(listAJson.data.every((b: any) => b.customerId === customerAId));
    assert.ok(!listAJson.data.some((b: any) => b.id === bookingBId));
  });

  it('TC-BOOKING-02/03/06: GET /api/bookings/:id blocks IDOR with 403 and returns sanitized tracking + receipt', async () => {
    // Customer A accessing Customer B's booking -> 403 Forbidden
    const idorRes = await fetch(`${baseUrl}/api/bookings/${bookingBId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(idorRes.status, 403);

    // Non-existent UUID -> 404 Not Found
    const notFoundRes = await fetch(
      `${baseUrl}/api/bookings/00000000-0000-4000-8000-000000000000`,
      {
        headers: { Authorization: `Bearer ${tokenA}` },
      }
    );
    assert.equal(notFoundRes.status, 404);

    // Create COMPLETED booking + job + receipt + signature for Customer A
    const completedBooking = await prisma.booking.create({
      data: {
        customerId: customerAId,
        pickupAddress: 'KTX Khu A',
        dropoffAddress: '12 Nguyen Gia Tri',
        estimatedVolume: 3.0,
        preferredTime: new Date(Date.now() + 6 * 60 * 60 * 1000),
        status: 'CONVERTED',
      },
    });
    bookingCompletedId = completedBooking.id;

    const completedJob = await prisma.job.create({
      data: {
        bookingId: completedBooking.id,
        assignedStaffId: staffId,
        scheduledAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
        status: 'COMPLETED',
        pickupCheckinAt: new Date(),
        deliveryAt: new Date(),
      },
    });

    const receipt = await prisma.completionReceipt.create({
      data: {
        jobId: completedJob.id,
        confirmedByName: 'Tran Van Tai',
        confirmedAt: new Date(),
        note: 'Giao dung gio, nguyen ven',
      },
    });

    await prisma.signature.create({
      data: {
        receiptId: receipt.id,
        signerName: 'Sinh Vien A',
        storageKey: 'internal/secret/sig-123.png',
        mimeType: 'image/png',
        signedAt: new Date(),
      },
    });

    const detailRes = await fetch(`${baseUrl}/api/bookings/${bookingCompletedId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as any;
    assert.equal(detailJson.data.tracking.phase, 'COMPLETED');
    assert.equal(detailJson.data.tracking.assignedStaff.displayName, 'Tran Van Tai (Tai xe)');
    assert.equal(detailJson.data.tracking.completionReceipt.signerName, 'Sinh Vien A');
    assert.equal(detailJson.data.tracking.completionReceipt.storageKey, undefined);
  });

  it('TC-BOOKING-04/05: POST /api/bookings/:id/cancel enforces reason, ownership, and state guards', async () => {
    // Reason too short -> 400
    const shortRes = await fetch(`${baseUrl}/api/bookings/${bookingCreatedId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ reason: 'abc' }),
    });
    assert.equal(shortRes.status, 400);

    // Customer B trying to cancel Customer A's booking -> 403
    const otherRes = await fetch(`${baseUrl}/api/bookings/${bookingCreatedId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ reason: 'Huy ho nguoi khac' }),
    });
    assert.equal(otherRes.status, 403);

    // Valid cancel on CREATED -> 200
    const cancelRes = await fetch(`${baseUrl}/api/bookings/${bookingCreatedId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ reason: 'Em doi lich chuyen phong sang tuan sau' }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as any;
    assert.equal(cancelJson.data.status, 'CANCELLED');
    assert.ok(cancelJson.data.cancelledAt);

    // Create CONVERTED booking -> cancel returns 409
    const convertedBooking = await prisma.booking.create({
      data: {
        customerId: customerAId,
        pickupAddress: '10 Ly Thuong Kiet',
        dropoffAddress: '20 To Hien Thanh',
        estimatedVolume: 2.0,
        preferredTime: new Date(Date.now() + 8 * 60 * 60 * 1000),
        status: 'CONVERTED',
      },
    });
    bookingConvertedId = convertedBooking.id;

    const conflictRes = await fetch(`${baseUrl}/api/bookings/${bookingConvertedId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ reason: 'Muon huy luc da dieu phoi' }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictJson = (await conflictRes.json()) as any;
    assert.match(conflictJson.error?.message, /liên hệ tổng đài/i);
  });
});
