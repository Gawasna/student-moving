import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  BookingCompleteness,
  BookingStatus,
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
import { getStorage } from '../src/storage';
import { purgeExpiredFieldMediaOrphans } from '../src/services/upload-policy.service';

// Minimal 1x1 valid PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

describe('Evidence Orphan Tracking & Governance', () => {
  let server: http.Server;
  let baseUrl: string;
  let customerId: string;
  let staffId: string;
  let staffToken: string;
  let bookingId: string;
  let jobId: string;
  const uploadedKeys: string[] = [];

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
        phone: `095${suffix.slice(-7)}`,
        displayName: 'Evidence Gov Customer',
        passwordHash,
      },
    });
    customerId = customer.id;

    const staff = await prisma.staff.create({
      data: {
        phone: `094${suffix.slice(-7)}`,
        displayName: 'Evidence Gov Staff',
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
        passwordHash,
      },
    });
    staffId = staff.id;
    staffToken = await signJwt(
      { sub: staff.id, phone: staff.phone, displayName: staff.displayName, role: 'staff' },
      ENV.AUTH_SECRET
    );

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: '12 Nguyen Luong Bang, Da Nang',
        dropoffAddress: '45 Le Duan, Da Nang',
        estimatedVolume: 1.5,
        preferredTime: new Date(Date.now() + 4 * 3600_000),
        completeness: BookingCompleteness.COMPLETE,
        status: BookingStatus.CONVERTED,
      },
    });
    bookingId = booking.id;

    const job = await prisma.job.create({
      data: {
        bookingId,
        assignedStaffId: staffId,
        scheduledAt: new Date(Date.now() + 4 * 3600_000),
        status: JobStatus.IN_PROGRESS,
      },
    });
    jobId = job.id;
    await prisma.jobAssignment.create({ data: { jobId, staffId } });
  });

  after(async () => {
    const storage = getStorage();
    for (const key of uploadedKeys) {
      await storage.delete(key).catch(() => undefined);
    }
    await prisma.fieldMediaAsset.deleteMany({ where: { jobId } });
    await prisma.evidence.deleteMany({ where: { jobId } });
    await prisma.job.deleteMany({ where: { id: jobId } });
    await prisma.booking.deleteMany({ where: { id: bookingId } });
    await prisma.staff.deleteMany({ where: { id: staffId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('tracks uploaded file as PENDING, marks ATTACHED on attach, and purges expired orphan', async () => {
    const uploadFile = async (): Promise<string> => {
      const form = new FormData();
      form.append('jobId', jobId);
      form.append('category', 'evidences');
      form.append('file', new Blob([TINY_PNG], { type: 'image/png' }), 'test.png');
      const res = await fetch(`${baseUrl}/api/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffToken}` },
        body: form,
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as any;
      const key = body.data.storageKey as string;
      uploadedKeys.push(key);
      return key;
    };

    const attachedKey = await uploadFile();
    const orphanKey = await uploadFile();

    // 1. Both start as PENDING with expiresAt
    const pendingAttached = await prisma.fieldMediaAsset.findUnique({ where: { storageKey: attachedKey } });
    assert.ok(pendingAttached);
    assert.equal(pendingAttached.status, 'PENDING');
    assert.ok(pendingAttached.expiresAt);

    // 2. Attach first file -> becomes ATTACHED and expiresAt cleared
    const attachRes = await fetch(`${baseUrl}/api/jobs/${jobId}/evidences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        type: EvidenceType.PICKUP,
        storageKey: attachedKey,
        mimeType: 'image/png',
        fileSize: TINY_PNG.length,
      }),
    });
    assert.equal(attachRes.status, 201);

    const afterAttach = await prisma.fieldMediaAsset.findUnique({ where: { storageKey: attachedKey } });
    assert.equal(afterAttach?.status, 'ATTACHED');
    assert.equal(afterAttach?.expiresAt, null);

    // 3. Expire orphan asset and run purgeExpiredFieldMediaOrphans
    await prisma.fieldMediaAsset.update({
      where: { storageKey: orphanKey },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const purgedCount = await purgeExpiredFieldMediaOrphans(new Date());
    assert.ok(purgedCount >= 1);

    const purgedOrphan = await prisma.fieldMediaAsset.findUnique({ where: { storageKey: orphanKey } });
    assert.equal(purgedOrphan?.status, 'PURGED');
    assert.ok(purgedOrphan?.purgedAt);
    assert.equal(await getStorage().exists(orphanKey), false);
    assert.equal(await getStorage().exists(attachedKey), true);

    // 4. Attempting to attach a PURGED key returns 410
    const expiredAttachRes = await fetch(`${baseUrl}/api/jobs/${jobId}/evidences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        type: EvidenceType.PICKUP,
        storageKey: orphanKey,
        mimeType: 'image/png',
        fileSize: TINY_PNG.length,
      }),
    });
    assert.equal(expiredAttachRes.status, 410);
  });
});
