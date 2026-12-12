import { describe, it, before, after } from 'node:test';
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

async function createSampleImageBuffer(width = 800, height = 600): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 30, g: 144, b: 255 },
    },
  })
    .png()
    .toBuffer();
}

async function uploadAvatar(
  baseUrl: string,
  token: string,
  fileBuffer: Buffer,
  filename = 'avatar.png',
  mimeType = 'image/png'
): Promise<{ status: number; body: any }> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(fileBuffer)], { type: mimeType }), filename);

  const res = await fetch(`${baseUrl}/api/staff/me/avatar`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const body = await res.json();
  return { status: res.status, body };
}

describe('Staff & Coordinator Internal Avatar APIs', () => {
  let server: http.Server;
  let baseUrl: string;
  let tmpStorageDir: string;
  let samplePng: Buffer;

  let staffId: string;
  let coordinatorId: string;
  let customerId: string;
  let staffToken: string;
  let coordinatorToken: string;
  let customerToken: string;

  before(async () => {
    tmpStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-staff-avatar-'));
    setStorage(new FilesystemStorageAdapter(tmpStorageDir));
    samplePng = await createSampleImageBuffer();

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const suffix = Date.now().toString().slice(-6);
    const staff = await prisma.staff.create({
      data: { phone: `0971${suffix}`, displayName: 'Avatar Test Staff', role: 'STAFF' },
    });
    staffId = staff.id;

    const coordinator = await prisma.staff.create({
      data: {
        phone: `0972${suffix}`,
        displayName: 'Avatar Test Coordinator',
        role: 'COORDINATOR',
      },
    });
    coordinatorId = coordinator.id;

    const customer = await prisma.customer.create({
      data: { phone: `0973${suffix}`, displayName: 'Avatar Test Customer' },
    });
    customerId = customer.id;

    staffToken = await signJwt(
      { sub: staffId, role: 'staff' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    coordinatorToken = await signJwt(
      { sub: coordinatorId, role: 'coordinator' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
    customerToken = await signJwt(
      { sub: customerId, role: 'customer' },
      ENV.AUTH_SECRET,
      { expiresInSeconds: 3600 }
    );
  });

  after(async () => {
    await prisma.staff.deleteMany({ where: { id: { in: [staffId, coordinatorId] } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });

    await new Promise<void>((resolve) => server.close(() => resolve()));
    setStorage(null);
    fs.rmSync(tmpStorageDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('allows staff to upload, replace (deleting old file), and delete their own avatar', async () => {
    const first = await uploadAvatar(baseUrl, staffToken, samplePng);
    assert.equal(first.status, 200);
    assert.equal(first.body.success, true);

    const firstKey = first.body.data.avatarKey as string;
    assert.ok(firstKey.startsWith(`avatars/${staffId}/`));
    assert.ok(firstKey.endsWith('.webp'));
    assert.equal(first.body.data.mimeType, 'image/webp');
    assert.equal(fs.existsSync(path.join(tmpStorageDir, firstKey)), true);

    const meAfterFirst = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    }).then((r) => r.json());
    assert.equal(meAfterFirst.data.user.avatarKey, firstKey);

    // Replace with second avatar -> first file must be removed
    const second = await uploadAvatar(baseUrl, staffToken, samplePng);
    assert.equal(second.status, 200);
    const secondKey = second.body.data.avatarKey as string;
    assert.notEqual(secondKey, firstKey);
    assert.equal(fs.existsSync(path.join(tmpStorageDir, firstKey)), false);
    assert.equal(fs.existsSync(path.join(tmpStorageDir, secondKey)), true);

    // Delete avatar -> file removed & avatarKey cleared
    const delRes = await fetch(`${baseUrl}/api/staff/me/avatar`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.data.avatarKey, null);
    assert.equal(fs.existsSync(path.join(tmpStorageDir, secondKey)), false);
  });

  it('allows coordinator to upload avatar and enforces internal-only read access', async () => {
    const uploaded = await uploadAvatar(baseUrl, coordinatorToken, samplePng);
    assert.equal(uploaded.status, 200);
    const coordKey = uploaded.body.data.avatarKey as string;
    assert.ok(coordKey.startsWith(`avatars/${coordinatorId}/`));

    // Coordinator can read own avatar
    const coordRead = await fetch(`${baseUrl}/api/files/${coordKey}`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.equal(coordRead.status, 200);
    assert.equal(coordRead.headers.get('content-type'), 'image/webp');

    // Internal staff can read coordinator avatar
    const staffRead = await fetch(`${baseUrl}/api/files/${coordKey}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffRead.status, 200);

    // Customer is strictly forbidden from reading internal avatars
    const customerRead = await fetch(`${baseUrl}/api/files/${coordKey}`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(customerRead.status, 403);

    // Unauthenticated request is rejected
    const anonRead = await fetch(`${baseUrl}/api/files/${coordKey}`);
    assert.equal(anonRead.status, 401);
  });

  it('rejects customer avatar mutations and invalid image magic bytes', async () => {
    const customerUpload = await uploadAvatar(baseUrl, customerToken, samplePng);
    assert.equal(customerUpload.status, 403);

    const customerDelete = await fetch(`${baseUrl}/api/staff/me/avatar`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(customerDelete.status, 403);

    const fakeJpeg = Buffer.from('not-actually-a-jpeg-file-payload');
    const invalidUpload = await uploadAvatar(
      baseUrl,
      staffToken,
      fakeJpeg,
      'fake.jpg',
      'image/jpeg'
    );
    assert.equal(invalidUpload.status, 400);
  });
});
