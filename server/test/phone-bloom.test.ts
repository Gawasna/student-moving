import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { PhoneBloomService } from '../src/services/phone-bloom.service';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';

describe('Server Service: PhoneBloomService', () => {
  it('should warm up from loader once and deduplicate concurrent initialize() calls', async () => {
    let loadCalls = 0;
    const service = new PhoneBloomService({
      expectedItems: 1000,
      falsePositiveRate: 0.01,
      loadPhones: async () => {
        loadCalls += 1;
        await new Promise((r) => setTimeout(r, 10));
        return ['0912345678', '+84 987 654 321'];
      },
      checkPhoneInDb: async () => false,
    });

    await Promise.all([service.initialize(), service.initialize(), service.initialize()]);

    assert.strictEqual(loadCalls, 1);
    assert.strictEqual(service.getStats().initialized, true);
    assert.strictEqual(service.getStats().itemCount, 2);
  });

  it('should short-circuit negative checks without hitting DB', async () => {
    let dbCheckCalls = 0;
    const service = new PhoneBloomService({
      expectedItems: 1000,
      falsePositiveRate: 0.001,
      loadPhones: async () => ['0912345678'],
      checkPhoneInDb: async () => {
        dbCheckCalls += 1;
        return false;
      },
    });

    const result = await service.checkPhoneAvailability('0388888888');
    assert.strictEqual(result.registered, false);
    assert.strictEqual(result.available, true);
    assert.strictEqual(result.source, 'bloom_negative');
    assert.strictEqual(dbCheckCalls, 0);
  });

  it('should verify positive hits against DB and recognize normalized +84/0 formats', async () => {
    const dbPhones = new Set(['0912345678']);
    let dbCheckCalls = 0;

    const service = new PhoneBloomService({
      expectedItems: 1000,
      falsePositiveRate: 0.01,
      loadPhones: async () => ['0912345678'],
      checkPhoneInDb: async (normalizedPhone) => {
        dbCheckCalls += 1;
        return dbPhones.has(normalizedPhone);
      },
    });

    const res = await service.checkPhoneAvailability('+84 912-345-678');
    assert.strictEqual(res.phone, '0912345678');
    assert.strictEqual(res.registered, true);
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.source, 'db_verified');
    assert.strictEqual(dbCheckCalls, 1);
  });

  it('should never falsely reject an unregistered phone even on a Bloom false positive', async () => {
    // Tiny bit array (1 item capacity, 0.99 FPR) forces collisions / false positives
    const dbPhones = new Set(['0912345678']);
    const service = new PhoneBloomService({
      expectedItems: 1,
      falsePositiveRate: 0.99,
      loadPhones: async () => ['0912345678'],
      checkPhoneInDb: async (normalizedPhone) => dbPhones.has(normalizedPhone),
    });

    // Even if Bloom filter says "mightContain = true", DB says false -> available: true
    const res = await service.checkPhoneAvailability('0399999999');
    assert.strictEqual(res.registered, false);
    assert.strictEqual(res.available, true);
  });

  it('should update Bloom filter via recordPhone() after new registration', async () => {
    const dbPhones = new Set<string>();
    let dbCheckCalls = 0;

    const service = new PhoneBloomService({
      expectedItems: 1000,
      falsePositiveRate: 0.001,
      loadPhones: async () => [],
      checkPhoneInDb: async (normalizedPhone) => {
        dbCheckCalls += 1;
        return dbPhones.has(normalizedPhone);
      },
    });

    const beforeReg = await service.checkPhoneAvailability('0933333333');
    assert.strictEqual(beforeReg.registered, false);
    assert.strictEqual(beforeReg.source, 'bloom_negative');
    assert.strictEqual(dbCheckCalls, 0);

    dbPhones.add('0933333333');
    service.recordPhone('+84 933 333 333');

    const afterReg = await service.checkPhoneAvailability('0933333333');
    assert.strictEqual(afterReg.registered, true);
    assert.strictEqual(afterReg.available, false);
    assert.strictEqual(afterReg.source, 'db_verified');
    assert.strictEqual(dbCheckCalls, 1);
  });

  it('should gracefully fall back to DB if warmup fails', async () => {
    const service = new PhoneBloomService({
      loadPhones: async () => {
        throw new Error('DB unavailable during warmup');
      },
      checkPhoneInDb: async (phone) => phone === '0911111111',
    });

    const existing = await service.checkPhoneAvailability('0911111111');
    assert.strictEqual(existing.registered, true);
    assert.strictEqual(existing.source, 'db_fallback');

    const nonExisting = await service.checkPhoneAvailability('0922222222');
    assert.strictEqual(nonExisting.registered, false);
    assert.strictEqual(nonExisting.source, 'db_fallback');
  });
});

describe('API Integration: Phone Availability Check & Bloom Filter Signup', () => {
  let server: http.Server;
  let baseUrl: string;
  let createdCustomerId: string | undefined;

  const uniqueSuffix = String(Date.now()).slice(-6);
  const testPhone = `0961${uniqueSuffix}`;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (createdCustomerId) {
      await prisma.customer.delete({ where: { id: createdCustomerId } }).catch(() => {});
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('should reject invalid phone on GET /api/v1/auth/check-phone with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/check-phone?phone=12345`);
    assert.strictEqual(res.status, 400);
    const json = (await res.json()) as any;
    assert.strictEqual(json.error?.code, 'VALIDATION_ERROR');
  });

  it('should report available=true before signup and available=false after signup', async () => {
    const checkBefore = await fetch(
      `${baseUrl}/api/v1/auth/check-phone?phone=${encodeURIComponent(testPhone)}`
    );
    assert.strictEqual(checkBefore.status, 200);
    const beforeJson = (await checkBefore.json()) as any;
    assert.strictEqual(beforeJson.success, true);
    assert.strictEqual(beforeJson.data.phone, testPhone);
    assert.strictEqual(beforeJson.data.available, true);
    assert.strictEqual(beforeJson.data.registered, false);

    const signupRes = await fetch(`${baseUrl}/api/v1/auth/customer/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: testPhone,
        displayName: 'Bloom Filter Test User',
        password: 'password123',
      }),
    });
    assert.strictEqual(signupRes.status, 201);
    const signupJson = (await signupRes.json()) as any;
    createdCustomerId = signupJson.data.customer.id;

    // Check with +84 international format as well
    const intlPhone = `+84${testPhone.slice(1)}`;
    const checkAfter = await fetch(
      `${baseUrl}/api/v1/auth/check-phone?phone=${encodeURIComponent(intlPhone)}`
    );
    assert.strictEqual(checkAfter.status, 200);
    const afterJson = (await checkAfter.json()) as any;
    assert.strictEqual(afterJson.data.phone, testPhone);
    assert.strictEqual(afterJson.data.available, false);
    assert.strictEqual(afterJson.data.registered, true);
  });
});
