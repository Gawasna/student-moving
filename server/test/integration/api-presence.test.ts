import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as ioClient, Socket } from 'socket.io-client';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { initRealtime, realtimeHub } from '../../src/realtime/socket';

describe('API Integration: Presence Statistics & Leave Beacon', () => {
  let server: http.Server;
  let baseUrl: string;
  let customerToken: string;
  let customerId: string;
  let staffToken: string;
  let coordinatorToken: string;
  const openSockets: Socket[] = [];

  before(async () => {
    process.env.NODE_ENV = 'test';
    const app = createApp();
    server = http.createServer(app);
    initRealtime(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const customer = await prisma.customer.findFirst();
    const staff = await prisma.staff.findFirst({ where: { role: 'STAFF', status: 'ACTIVE' } });
    const coordinator = await prisma.staff.findFirst({ where: { role: 'COORDINATOR', status: 'ACTIVE' } });

    assert.ok(customer, 'Seeded customer required');
    assert.ok(staff, 'Seeded staff required');
    assert.ok(coordinator, 'Seeded coordinator required');

    customerId = customer.id;
    customerToken = `mock-jwt-customer-${customer.id}`;
    staffToken = `mock-jwt-staff-${staff.id}`;
    coordinatorToken = `mock-jwt-coordinator-${coordinator.id}`;
  });

  after(async () => {
    for (const sock of openSockets) {
      sock.disconnect();
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('rejects unauthenticated requests to GET /api/v1/presence/stats with 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/presence/stats`);
    assert.strictEqual(res.status, 401);
  });

  it('rejects customer and staff from GET /api/v1/presence/stats with 403 FORBIDDEN', async () => {
    const customerRes = await fetch(`${baseUrl}/api/v1/presence/stats`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(customerRes.status, 403);

    const staffRes = await fetch(`${baseUrl}/api/v1/presence/stats`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(staffRes.status, 403);
  });

  it('returns 3-actor statistics for coordinator and tracks ONLINE -> AWAY (with WORKER) -> leave beacon', async () => {
    const windowSocket = ioClient(baseUrl, {
      auth: { token: customerToken, clientKind: 'WINDOW' },
      transports: ['websocket'],
    });
    const workerSocket = ioClient(baseUrl, {
      auth: { token: customerToken, clientKind: 'WORKER' },
      transports: ['websocket'],
    });
    openSockets.push(windowSocket, workerSocket);

    await Promise.all([
      new Promise<void>((resolve) => windowSocket.on('connect', () => resolve())),
      new Promise<void>((resolve) => workerSocket.on('connect', () => resolve())),
    ]);

    assert.strictEqual(realtimeHub.getPresenceStatus(customerId), 'ONLINE');
    assert.strictEqual(realtimeHub.isUserActivelyViewing(customerId), true);

    const onlineStatsRes = await fetch(`${baseUrl}/api/v1/presence/stats`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.strictEqual(onlineStatsRes.status, 200);
    const onlineJson = (await onlineStatsRes.json()) as any;
    assert.strictEqual(onlineJson.success, true);
    assert.ok(onlineJson.data.summary.customer.online >= 1);
    assert.ok(Array.isArray(onlineJson.data.actors.staff));
    assert.ok(Array.isArray(onlineJson.data.actors.coordinators));

    // Switch WINDOW tab to AWAY; WORKER socket must NOT keep user ONLINE
    windowSocket.emit('presence:state', {
      state: 'AWAY',
      clientKind: 'WINDOW',
      reason: 'TAB_HIDDEN',
      immediate: true,
    });

    await new Promise((r) => setTimeout(r, 80));
    assert.strictEqual(realtimeHub.getPresenceStatus(customerId), 'AWAY');
    assert.strictEqual(realtimeHub.isUserActivelyViewing(customerId), false);

    // Switch back to ONLINE, then test sendBeacon-style leave endpoint
    windowSocket.emit('presence:state', {
      state: 'ONLINE',
      clientKind: 'WINDOW',
      immediate: true,
    });
    await new Promise((r) => setTimeout(r, 80));
    assert.strictEqual(realtimeHub.getPresenceStatus(customerId), 'ONLINE');

    const leaveRes = await fetch(`${baseUrl}/api/v1/presence/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: customerToken }),
    });
    assert.strictEqual(leaveRes.status, 200);
    assert.strictEqual(realtimeHub.getPresenceStatus(customerId), 'AWAY');
  });
});
