import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { signJwt } from '@student-moving/shared';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';

describe('API Integration: Booking Routes (TASK-SDLC-20261124-customer-h)', () => {
  let server: http.Server;
  let baseUrl: string;
  let testCustomerId: string;
  const testPhone = `0977${Date.now().toString().slice(-6)}`;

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
        phone: `0988${Date.now().toString().slice(-6)}`,
        displayName: 'Test Customer Hero Flow',
      },
    });
    testCustomerId = customer.id;
  });

  after(async () => {
    await prisma.booking.deleteMany({
      where: {
        OR: [
          { customerId: testCustomerId },
          { customer: { phone: testPhone } },
        ],
      },
    });
    await prisma.customer.deleteMany({
      where: {
        OR: [{ id: testCustomerId }, { phone: testPhone }],
      },
    });
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('TC-01.1: should return 400 VALIDATION_ERROR when required fields are missing', async () => {
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error?.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(body.error?.details));
    const fields = body.error.details.map((d: any) => d.field);
    assert.ok(fields.includes('pickupAddress'));
    assert.ok(fields.includes('dropoffAddress'));
    assert.ok(fields.includes('estimatedVolume'));
    assert.ok(fields.includes('preferredTime'));
  });

  it('TC-01.2: should return 400 when estimatedVolume is zero or negative', async () => {
    const futureTime = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pickupAddress: 'KTX Khu B, Linh Trung',
        dropoffAddress: '45 Ung Van Khiem, Binh Thanh',
        estimatedVolume: 0,
        preferredTime: futureTime,
        phone: testPhone,
      }),
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error?.code, 'VALIDATION_ERROR');
    const volDetail = body.error.details.find((d: any) => d.field === 'estimatedVolume');
    assert.ok(volDetail);
  });

  it('TC-01.3: should return 400 when preferredTime is less than 2 hours in advance', async () => {
    const pastTime = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // only 30 mins
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pickupAddress: 'KTX Khu B, Linh Trung',
        dropoffAddress: '45 Ung Van Khiem, Binh Thanh',
        estimatedVolume: 2.5,
        preferredTime: pastTime,
        phone: testPhone,
      }),
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error?.code, 'VALIDATION_ERROR');
    const timeDetail = body.error.details.find((d: any) => d.field === 'preferredTime');
    assert.ok(timeDetail);
  });

  it('TC-01.4: should successfully create booking with guest phone (201 CREATED)', async () => {
    const validFutureTime = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pickupAddress: 'KTX Khu B (Tang 4, Thang bo)',
        dropoffAddress: '12 Vo Oanh, Binh Thanh',
        estimatedVolume: 3.2,
        preferredTime: validFutureTime,
        phone: testPhone,
        customerNote: 'Co tu lanh va gia sach can xe van',
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.id);
    assert.equal(body.data.status, 'CREATED');
    assert.equal(body.data.estimatedVolume, 3.2);
    assert.ok(body.data.customer?.id);
    assert.equal(body.data.customer?.phone, testPhone);
    assert.ok(body.data.pickupAddress.includes('Co tu lanh va gia sach can xe van'));
  });

  it('TC-01.5: should successfully create booking with existing customerId', async () => {
    const validFutureTime = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId: testCustomerId,
        pickupAddress: 'KTX Khu A (Tang 2, Thang may)',
        dropoffAddress: '78 Bach Dang, Tan Binh',
        estimatedVolume: 1.8,
        preferredTime: validFutureTime,
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.customerId, testCustomerId);
    assert.equal(body.data.status, 'CREATED');
  });

  it('TC-01.6: should return list of bookings on GET /api/bookings', async () => {
    const token = await signJwt(
      {
        sub: testCustomerId,
        phone: testPhone,
        role: 'customer',
        displayName: 'Test Customer Hero Flow',
      },
      ENV.AUTH_SECRET
    );
    const res = await fetch(`${baseUrl}/api/bookings?customerId=${testCustomerId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length >= 1);
  });
});
