import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { ENV } from '../../src/config/env';
import { FilesystemStorageAdapter, setStorage } from '../../src/storage';
import {
  BookingStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  JobStatus,
  signJwt,
} from '@student-moving/shared';

const TINY_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('API Integration: Items, Inspections, Files & Atomic Completion', () => {
  let server: http.Server;
  let baseUrl: string;
  let staffId: string;
  let otherStaffId: string;
  let customerId: string;
  let jobId: string;
  let staffToken: string;
  let otherStaffToken: string;
  let tmpStorageDir: string;

  before(async () => {
    tmpStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-test-storage-'));
    setStorage(new FilesystemStorageAdapter(tmpStorageDir));

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const staff = await prisma.staff.create({
      data: { phone: `0951${Date.now().toString().slice(-6)}`, displayName: 'Nhan Vien A', role: 'STAFF' },
    });
    staffId = staff.id;
    const other = await prisma.staff.create({
      data: { phone: `0952${Date.now().toString().slice(-6)}`, displayName: 'Nhan Vien B', role: 'STAFF' },
    });
    otherStaffId = other.id;

    staffToken = await signJwt({ sub: staffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });
    otherStaffToken = await signJwt({ sub: otherStaffId, role: 'staff' }, ENV.AUTH_SECRET, { expiresInSeconds: 3600 });

    const customer = await prisma.customer.create({
      data: { phone: `0953${Date.now().toString().slice(-6)}`, displayName: 'Sinh Vien Nguyen Van C' },
    });
    customerId = customer.id;

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: 'KTX Khu A',
        dropoffAddress: 'Quan 7',
        estimatedVolume: 3.0,
        preferredTime: new Date(Date.now() + 86400000),
        status: BookingStatus.CONFIRMED,
      },
    });

    const job = await prisma.job.create({
      data: {
        bookingId: booking.id,
        assignedStaffId: staffId,
        scheduledAt: new Date(Date.now() + 86400000),
        status: JobStatus.IN_PROGRESS,
        version: 2,
      },
    });
    jobId = job.id;
  });

  after(async () => {
    if (jobId) {
      await prisma.signature.deleteMany({ where: { receipt: { jobId } } }).catch(() => {});
      await prisma.completionReceipt.deleteMany({ where: { jobId } }).catch(() => {});
      await prisma.evidence.deleteMany({ where: { jobId } }).catch(() => {});
      await prisma.itemInspection.deleteMany({ where: { item: { jobId } } }).catch(() => {});
      await prisma.item.deleteMany({ where: { jobId } }).catch(() => {});
      await prisma.job.delete({ where: { id: jobId } }).catch(() => {});
    }
    if (customerId) {
      await prisma.booking.deleteMany({ where: { customerId } }).catch(() => {});
      await prisma.customer.delete({ where: { id: customerId } }).catch(() => {});
    }
    if (staffId) await prisma.staff.delete({ where: { id: staffId } }).catch(() => {});
    if (otherStaffId) await prisma.staff.delete({ where: { id: otherStaffId } }).catch(() => {});
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    setStorage(null);
    if (tmpStorageDir) {
      fs.rmSync(tmpStorageDir, { recursive: true, force: true });
    }
  });

  it('supports item CRUD, PICKUP/DELIVERY inspections, authenticated file upload/download, and atomic job completion', async () => {
    const itemId = crypto.randomUUID();
    const createRes = await fetch(`${baseUrl}/api/jobs/${jobId}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ id: itemId, name: 'Tu lanh mini', quantity: 1 }),
    });
    assert.strictEqual(createRes.status, 201);

    const patchRes = await fetch(`${baseUrl}/api/items/${itemId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ quantity: 2 }),
    });
    assert.strictEqual(patchRes.status, 200);

    const pickupInsp = await fetch(`${baseUrl}/api/items/${itemId}/inspections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        checkpoint: InspectionCheckpoint.PICKUP,
        quantity: 2,
        condition: ItemCondition.GOOD,
        inspectedAt: new Date().toISOString(),
      }),
    });
    assert.strictEqual(pickupInsp.status, 201);

    // Multipart upload
    const form = new FormData();
    form.append('jobId', jobId);
    form.append('category', 'evidence');
    form.append('file', new Blob([Buffer.from('fake-jpeg-bytes')], { type: 'image/jpeg' }), 'photo.jpg');

    const uploadRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: form,
    });
    assert.strictEqual(uploadRes.status, 201);
    const uploadJson = (await uploadRes.json()) as {
      data: { storageKey: string; mimeType: string; fileSize: number };
    };
    const { storageKey } = uploadJson.data;
    assert.ok(storageKey.startsWith(`evidences/${jobId}/`));

    const attachRes = await fetch(`${baseUrl}/api/jobs/${jobId}/evidences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        itemId,
        type: EvidenceType.PICKUP,
        storageKey,
        mimeType: 'image/jpeg',
        fileSize: uploadJson.data.fileSize,
        capturedAt: new Date().toISOString(),
      }),
    });
    assert.strictEqual(attachRes.status, 201);

    // Unauthenticated download blocked; other staff blocked; owner allowed
    const unauthDownload = await fetch(`${baseUrl}/api/files/${storageKey}`);
    assert.strictEqual(unauthDownload.status, 401);

    const otherDownload = await fetch(`${baseUrl}/api/files/${storageKey}`, {
      headers: { Authorization: `Bearer ${otherStaffToken}` },
    });
    assert.strictEqual(otherDownload.status, 403);

    const ownerDownload = await fetch(`${baseUrl}/api/files/${storageKey}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(ownerDownload.status, 200);

    // Advance job to DELIVERY_INSPECTION
    for (const nextStatus of [
      JobStatus.PICKUP_COMPLETED,
      JobStatus.IN_TRANSIT,
      JobStatus.DELIVERY_INSPECTION,
    ]) {
      const sRes = await fetch(`${baseUrl}/api/jobs/${jobId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      assert.strictEqual(sRes.status, 200);
    }

    // Complete job atomically with confirmedByName + signerName
    const completeRes = await fetch(`${baseUrl}/api/jobs/${jobId}/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        confirmedByName: 'Nhan Vien A',
        signerName: 'Sinh Vien Nguyen Van C',
        confirmedAt: new Date().toISOString(),
        note: 'Da ban giao du 2 tu lanh',
        signatureBase64: TINY_PNG_BASE64,
        expectedVersion: 5,
      }),
    });
    assert.strictEqual(completeRes.status, 200);
    const completeJson = (await completeRes.json()) as {
      data: {
        job: { status: string; version: number };
        completionReceipt: {
          confirmedByName: string;
          signature?: { signerName: string; storageKey: string } | null;
        };
      };
    };
    assert.strictEqual(completeJson.data.job.status, JobStatus.COMPLETED);
    assert.strictEqual(completeJson.data.completionReceipt.confirmedByName, 'Nhan Vien A');
    assert.strictEqual(completeJson.data.completionReceipt.signature?.signerName, 'Sinh Vien Nguyen Van C');
  });
});
