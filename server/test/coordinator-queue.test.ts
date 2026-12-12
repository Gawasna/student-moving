import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';
import { ENV } from '../src/config/env';
import { signJwt } from '@student-moving/shared';

describe('API Integration: Coordinator Claim Queue & Concurrency', () => {
  let server: http.Server;
  let baseUrl: string;

  let customerId: string;
  let coord1Id: string;
  let coord2Id: string;
  let roomId: string;

  let customerToken: string;
  let coord1Token: string;
  let coord2Token: string;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const suffix = Date.now().toString().slice(-6);
    const customer = await prisma.customer.create({
      data: { phone: `0961${suffix}`, displayName: 'Queue Customer' },
    });
    customerId = customer.id;

    const coord1 = await prisma.staff.create({
      data: { phone: `0962${suffix}`, displayName: 'Coord One', role: 'COORDINATOR' },
    });
    coord1Id = coord1.id;

    const coord2 = await prisma.staff.create({
      data: { phone: `0963${suffix}`, displayName: 'Coord Two', role: 'COORDINATOR' },
    });
    coord2Id = coord2.id;

    customerToken = await signJwt({ sub: customerId, role: 'customer' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    coord1Token = await signJwt({ sub: coord1Id, role: 'coordinator' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    coord2Token = await signJwt({ sub: coord2Id, role: 'coordinator' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
  });

  after(async () => {
    await prisma.notification.deleteMany({
      where: { recipientId: { in: [customerId, coord1Id, coord2Id] } },
    });
    if (roomId) {
      await prisma.chatRoom.delete({ where: { id: roomId } }).catch(() => {});
    }
    await prisma.staff.deleteMany({ where: { id: { in: [coord1Id, coord2Id] } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('allows only one coordinator to claim a pending room under concurrent requests and supports release', async () => {
    const roomRes = await fetch(`${baseUrl}/api/chat/rooms/me`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(roomRes.status, 200);
    const roomBody = (await roomRes.json()) as { data: { id: string } };
    roomId = roomBody.data.id;

    // Before customer sends a message, room must NOT enter the pending queue
    const preQueueRes = await fetch(`${baseUrl}/api/chat/coordinator/queue`, {
      headers: { Authorization: `Bearer ${coord1Token}` },
    });
    assert.strictEqual(preQueueRes.status, 200);
    const preQueueBody = (await preQueueRes.json()) as { data: Array<{ roomId: string }> };
    assert.ok(!preQueueBody.data.some((q) => q.roomId === roomId));

    // Customer sends greeting message while coordinators are offline -> enters PENDING_CLAIM queue
    const sendRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({ content: 'Yêu cầu tư vấn dịch vụ' }),
    });
    assert.strictEqual(sendRes.status, 201);

    const queueRes = await fetch(`${baseUrl}/api/chat/coordinator/queue`, {
      headers: { Authorization: `Bearer ${coord1Token}` },
    });
    assert.strictEqual(queueRes.status, 200);
    const queueBody = (await queueRes.json()) as { data: Array<{ roomId: string }> };
    assert.ok(queueBody.data.some((q) => q.roomId === roomId));

    const [claim1, claim2] = await Promise.all([
      fetch(`${baseUrl}/api/chat/rooms/${roomId}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${coord1Token}` },
      }),
      fetch(`${baseUrl}/api/chat/rooms/${roomId}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${coord2Token}` },
      }),
    ]);

    const statuses = [claim1.status, claim2.status].sort((a, b) => a - b);
    assert.deepStrictEqual(statuses, [200, 409]);

    const winnerToken = claim1.status === 200 ? coord1Token : coord2Token;
    const releaseRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/release`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${winnerToken}` },
    });
    assert.strictEqual(releaseRes.status, 200);
    const releaseBody = (await releaseRes.json()) as { data: { released: boolean } };
    assert.strictEqual(releaseBody.data.released, true);
  });
});
