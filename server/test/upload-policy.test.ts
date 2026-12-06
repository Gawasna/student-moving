import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { signJwt } from '@student-moving/shared';
import { createApp } from '../src/app';
import { ENV } from '../src/config/env';
import { prisma } from '../src/db/prisma';
import { FilesystemStorageAdapter, setStorage } from '../src/storage';
import {
  acquireConcurrencySlot,
  purgeExpiredOrphans,
  resetInMemoryUploadPolicyState,
} from '../src/services/upload-policy.service';

async function createSamplePngBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: { r: 20, g: 120, b: 200 },
    },
  })
    .png()
    .toBuffer();
}

async function uploadAttachment(
  baseUrl: string,
  roomId: string,
  token: string,
  fileBuffer: Buffer,
  filename = 'test.png',
  mimeType = 'image/png'
): Promise<{ status: number; body: any; headers: Headers }> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(fileBuffer)], { type: mimeType }), filename);

  const res = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  });

  const body = await res.json();
  return { status: res.status, body, headers: res.headers };
}

describe('Upload Rate Limiting, Storage Cap & Abuse Policy (Customer Only)', () => {
  let server: http.Server;
  let baseUrl: string;
  let tmpStorageDir: string;
  let samplePng: Buffer;

  let customerId: string;
  let staffId: string;
  let roomId: string;
  let customerToken: string;
  let staffToken: string;

  const originalEnvSnapshot = {
    UPLOAD_POLICY_ENFORCE: ENV.UPLOAD_POLICY_ENFORCE,
    UPLOAD_RATE_LIMIT_MAX: ENV.UPLOAD_RATE_LIMIT_MAX,
    UPLOAD_RATE_LIMIT_WINDOW_SEC: ENV.UPLOAD_RATE_LIMIT_WINDOW_SEC,
    UPLOAD_MAX_CONCURRENT_PER_USER: ENV.UPLOAD_MAX_CONCURRENT_PER_USER,
    UPLOAD_SHORT_CAP_MB: ENV.UPLOAD_SHORT_CAP_MB,
    UPLOAD_SHORT_CAP_COUNT: ENV.UPLOAD_SHORT_CAP_COUNT,
    UPLOAD_SHORT_CAP_WINDOW_HOURS: ENV.UPLOAD_SHORT_CAP_WINDOW_HOURS,
    UPLOAD_LONG_CAP_MB: ENV.UPLOAD_LONG_CAP_MB,
    UPLOAD_LONG_CAP_COUNT: ENV.UPLOAD_LONG_CAP_COUNT,
    UPLOAD_ORPHAN_TTL_MINUTES: ENV.UPLOAD_ORPHAN_TTL_MINUTES,
    UPLOAD_STRIKE_LIMIT: ENV.UPLOAD_STRIKE_LIMIT,
    UPLOAD_STRIKE_WINDOW_MINUTES: ENV.UPLOAD_STRIKE_WINDOW_MINUTES,
    UPLOAD_BAN_MINUTES: ENV.UPLOAD_BAN_MINUTES,
  };

  before(async () => {
    tmpStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-upload-policy-'));
    setStorage(new FilesystemStorageAdapter(tmpStorageDir));
    samplePng = await createSamplePngBuffer();

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const suffix = Date.now().toString().slice(-6);
    const customer = await prisma.customer.create({
      data: { phone: `0981${suffix}`, displayName: 'Policy Customer' },
    });
    customerId = customer.id;

    const staff = await prisma.staff.create({
      data: { phone: `0982${suffix}`, displayName: 'Policy Staff', role: 'STAFF' },
    });
    staffId = staff.id;

    const room = await prisma.chatRoom.create({
      data: {
        customerId,
        memberships: {
          create: [
            { memberType: 'CUSTOMER', memberId: customerId, status: 'ACTIVE' },
            { memberType: 'STAFF', memberId: staffId, status: 'ACTIVE' },
          ],
        },
      },
    });
    roomId = room.id;

    customerToken = await signJwt(
      { sub: customerId, role: 'customer' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    staffToken = await signJwt(
      { sub: staffId, role: 'staff' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
  });

  beforeEach(async () => {
    resetInMemoryUploadPolicyState();
    await prisma.chatMediaAsset.deleteMany({ where: { customerId } });
    await prisma.chatMessage.deleteMany({ where: { roomId } });
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        uploadBlockedUntil: null,
        uploadStrikes: 0,
        uploadStrikeWindowStart: null,
      },
    });

    ENV.UPLOAD_POLICY_ENFORCE = true;
    ENV.UPLOAD_RATE_LIMIT_MAX = 5;
    ENV.UPLOAD_RATE_LIMIT_WINDOW_SEC = 60;
    ENV.UPLOAD_MAX_CONCURRENT_PER_USER = 2;
    ENV.UPLOAD_SHORT_CAP_MB = 30;
    ENV.UPLOAD_SHORT_CAP_COUNT = 10;
    ENV.UPLOAD_SHORT_CAP_WINDOW_HOURS = 1;
    ENV.UPLOAD_LONG_CAP_MB = 150;
    ENV.UPLOAD_LONG_CAP_COUNT = 40;
    ENV.UPLOAD_ORPHAN_TTL_MINUTES = 15;
    ENV.UPLOAD_STRIKE_LIMIT = 5;
    ENV.UPLOAD_STRIKE_WINDOW_MINUTES = 10;
    ENV.UPLOAD_BAN_MINUTES = 60;
  });

  afterEach(() => {
    Object.assign(ENV, originalEnvSnapshot);
    resetInMemoryUploadPolicyState();
  });

  after(async () => {
    await prisma.chatMediaAsset.deleteMany({ where: { customerId } });
    await prisma.chatMessage.deleteMany({ where: { roomId } });
    await prisma.roomMembership.deleteMany({ where: { roomId } });
    await prisma.chatRoom.deleteMany({ where: { id: roomId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.staff.deleteMany({ where: { id: staffId } });

    setStorage(null);
    fs.rmSync(tmpStorageDir, { recursive: true, force: true });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('bypasses all checks when UPLOAD_POLICY_ENFORCE is false (dev flag)', async () => {
    ENV.UPLOAD_POLICY_ENFORCE = false;
    ENV.UPLOAD_RATE_LIMIT_MAX = 1;

    const r1 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    const r2 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);

    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
  });

  it('exempts staff/coordinator actors from customer upload limits', async () => {
    ENV.UPLOAD_RATE_LIMIT_MAX = 1;

    const r1 = await uploadAttachment(baseUrl, roomId, staffToken, samplePng);
    const r2 = await uploadAttachment(baseUrl, roomId, staffToken, samplePng);
    const r3 = await uploadAttachment(baseUrl, roomId, staffToken, samplePng);

    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    assert.equal(r3.status, 201);
  });

  it('enforces per-window rate limit and concurrency limit before multer', async () => {
    ENV.UPLOAD_RATE_LIMIT_MAX = 2;

    const ok1 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    const ok2 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    const blocked = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);

    assert.equal(ok1.status, 201);
    assert.equal(ok2.status, 201);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'UPLOAD_RATE_LIMIT_EXCEEDED');
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);

    // Concurrency slot saturation test
    resetInMemoryUploadPolicyState();
    ENV.UPLOAD_RATE_LIMIT_MAX = 10;
    ENV.UPLOAD_MAX_CONCURRENT_PER_USER = 1;

    const release = acquireConcurrencySlot(customerId);
    try {
      const concurrentBlocked = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
      assert.equal(concurrentBlocked.status, 429);
      assert.equal(concurrentBlocked.body.error.code, 'UPLOAD_CONCURRENCY_EXCEEDED');
    } finally {
      release();
    }
  });

  it('enforces short-term upload cap by count', async () => {
    ENV.UPLOAD_RATE_LIMIT_MAX = 20;
    ENV.UPLOAD_SHORT_CAP_COUNT = 2;

    const r1 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    const r2 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    const r3 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);

    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    assert.equal(r3.status, 429);
    assert.equal(r3.body.error.code, 'UPLOAD_SHORT_CAP_EXCEEDED');
  });

  it('purges oldest attached media FIFO when long-term cap is exceeded while preserving ChatMessage', async () => {
    ENV.UPLOAD_RATE_LIMIT_MAX = 20;
    ENV.UPLOAD_SHORT_CAP_COUNT = 20;
    ENV.UPLOAD_LONG_CAP_COUNT = 2;

    // Upload #1 and attach to message
    const u1 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    assert.equal(u1.status, 201);
    const key1 = u1.body.data.storageKey as string;
    const thumb1 = u1.body.data.thumbnailKey as string;

    const msgRes1 = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        messageType: 'IMAGE',
        content: 'First photo',
        attachmentKey: key1,
        thumbnailKey: thumb1,
        attachmentMime: 'image/webp',
        attachmentSize: u1.body.data.fileSize,
      }),
    });
    assert.equal(msgRes1.status, 201);
    const msg1Id = (await msgRes1.json()).data.id as string;

    // Upload #2
    const u2 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    assert.equal(u2.status, 201);

    // Upload #3 triggers FIFO purge of #1 (since LONG_CAP_COUNT = 2)
    const u3 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    assert.equal(u3.status, 201);

    const purgedAsset = await prisma.chatMediaAsset.findUnique({ where: { storageKey: key1 } });
    assert.equal(purgedAsset?.status, 'PURGED');
    assert.ok(purgedAsset?.purgedAt);

    // Physical file must be deleted
    assert.equal(fs.existsSync(path.join(tmpStorageDir, key1)), false);
    assert.equal(fs.existsSync(path.join(tmpStorageDir, thumb1)), false);

    // ChatMessage must be preserved with nulled attachmentKey and non-null attachmentPurgedAt
    const msg1 = await prisma.chatMessage.findUnique({ where: { id: msg1Id } });
    assert.ok(msg1);
    assert.equal(msg1.content, 'First photo');
    assert.equal(msg1.attachmentKey, null);
    assert.equal(msg1.thumbnailKey, null);
    assert.ok(msg1.attachmentPurgedAt);
  });

  it('cleans up expired orphan uploads and rejects attaching purged keys', async () => {
    const u1 = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    assert.equal(u1.status, 201);
    const key1 = u1.body.data.storageKey as string;

    // Force expiresAt into the past
    await prisma.chatMediaAsset.update({
      where: { storageKey: key1 },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const purgedCount = await purgeExpiredOrphans();
    assert.equal(purgedCount, 1);
    assert.equal(fs.existsSync(path.join(tmpStorageDir, key1)), false);

    // Attempting to send a message referencing the purged key returns 410
    const msgRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        messageType: 'IMAGE',
        content: 'Stale photo',
        attachmentKey: key1,
      }),
    });
    assert.equal(msgRes.status, 410);
    const msgBody = await msgRes.json();
    assert.equal(msgBody.error.code, 'ATTACHMENT_EXPIRED');
  });

  it('temporarily blocks customer upload after repeated fake/invalid image strikes', async () => {
    ENV.UPLOAD_RATE_LIMIT_MAX = 20;
    ENV.UPLOAD_STRIKE_LIMIT = 3;
    ENV.UPLOAD_BAN_MINUTES = 30;

    const fakeJpeg = Buffer.from('not-a-real-jpeg-file-payload-1234567890');

    for (let i = 0; i < 3; i++) {
      const res = await uploadAttachment(baseUrl, roomId, customerToken, fakeJpeg, 'fake.jpg', 'image/jpeg');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_IMAGE_FILE');
    }

    // Next valid upload should be blocked immediately
    const blocked = await uploadAttachment(baseUrl, roomId, customerToken, samplePng);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'UPLOAD_TEMPORARILY_BLOCKED');
  });
});
