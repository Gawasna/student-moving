import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';
import { ENV } from '../src/config/env';
import { realtimeHub } from '../src/realtime/socket';
import {
  clearPendingQueueTimers,
  ensureOrAutoAssignCoordinator,
  handleCoordinatorOnline,
  PENDING_CLAIM_AUTO_ASSIGN_DELAY_MS,
  releaseRoom,
  setPendingClaimTimeoutMsForTest,
} from '../src/services/coordinator-queue.service';
import { signJwt } from '@student-moving/shared';

describe('API Integration: Coordinator Inbox, Internal Direct & Auto-Assign', () => {
  let server: http.Server;
  let baseUrl: string;

  let customerId: string;
  let coordId: string;
  let peerCoordId: string;
  let staffId: string;
  let directRoomId: string;
  let customerRoomId: string;
  let customer2Id: string;
  let customer2RoomId: string;

  let customerToken: string;
  let coordToken: string;
  let staffToken: string;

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
      data: { phone: `0971${suffix}`, displayName: 'Inbox Test Customer' },
    });
    customerId = customer.id;

    const coord = await prisma.staff.create({
      data: { phone: `0972${suffix}`, displayName: 'Inbox Coordinator', role: 'COORDINATOR' },
    });
    coordId = coord.id;

    const peerCoord = await prisma.staff.create({
      data: { phone: `0973${suffix}`, displayName: 'Peer Coordinator', role: 'COORDINATOR' },
    });
    peerCoordId = peerCoord.id;

    const staff = await prisma.staff.create({
      data: { phone: `0974${suffix}`, displayName: 'Field Staff', role: 'STAFF' },
    });
    staffId = staff.id;

    customerToken = await signJwt({ sub: customerId, role: 'customer' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    coordToken = await signJwt({ sub: coordId, role: 'coordinator' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    staffToken = await signJwt({ sub: staffId, role: 'staff' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
  });

  after(async () => {
    const roomIds = [directRoomId, customerRoomId, customer2RoomId].filter(Boolean);
    if (roomIds.length > 0) {
      await prisma.chatMessage.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.coordinatorAssignment.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.roomMembership.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.chatRoom.deleteMany({ where: { id: { in: roomIds } } });
    }
    await prisma.notification.deleteMany({
      where: {
        recipientId: { in: [customerId, customer2Id, coordId, peerCoordId, staffId].filter(Boolean) },
      },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [customerId, customer2Id].filter(Boolean) } },
    });
    await prisma.staff.deleteMany({ where: { id: { in: [coordId, peerCoordId, staffId] } } });

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('opens an INTERNAL_DIRECT room between coordinator and staff and blocks customer access', async () => {
    const res = await fetch(`${baseUrl}/api/chat/rooms/direct`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordToken}`,
      },
      body: JSON.stringify({ targetStaffId: staffId }),
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: { id: string; roomType: string; customerId: string | null; peerStaffId: string };
    };
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data?.roomType, 'INTERNAL_DIRECT');
    assert.equal(json.data?.customerId, null);
    assert.equal(json.data?.peerStaffId, staffId);
    directRoomId = json.data!.id;

    // Staff can send a message in this internal direct room
    const staffSendRes = await fetch(`${baseUrl}/api/chat/rooms/${directRoomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ content: 'Em đang trên đường tới điểm lấy hàng.' }),
    });
    assert.equal(staffSendRes.status, 201);

    // Customer must be denied access to internal direct room
    const custAccessRes = await fetch(`${baseUrl}/api/chat/rooms/${directRoomId}/messages`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(custAccessRes.status, 403);
  });

  it('lists unified coordinator inbox contacts with CUSTOMER, STAFF and COORDINATOR', async () => {
    const res = await fetch(`${baseUrl}/api/chat/coordinator/inbox`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: Array<{
        actorType: string;
        actorId: string;
        workPriorityTier: number;
        roomId: string | null;
      }>;
    };
    assert.equal(res.status, 200);
    assert.equal(json.success, true);

    const contacts = json.data ?? [];
    const staffContact = contacts.find((c) => c.actorType === 'STAFF' && c.actorId === staffId);
    const peerCoordContact = contacts.find(
      (c) => c.actorType === 'COORDINATOR' && c.actorId === peerCoordId
    );
    assert.ok(staffContact, 'Expected staff contact in coordinator inbox');
    assert.equal(staffContact.roomId, directRoomId);
    assert.ok(peerCoordContact, 'Expected peer coordinator contact in coordinator inbox');
  });

  it('auto-assigns customer room immediately when an online coordinator is available', async () => {
    const room = await prisma.chatRoom.create({
      data: { roomType: 'CUSTOMER_SUPPORT', customerId },
    });
    customerRoomId = room.id;

    const origIsOnline = realtimeHub.isCoordinatorOnline.bind(realtimeHub);
    realtimeHub.isCoordinatorOnline = (id: string) => id === coordId;
    try {
      const assignment = await ensureOrAutoAssignCoordinator(customerRoomId);
      assert.equal(assignment.status, 'ACTIVE');
      assert.equal(assignment.coordinatorId, coordId);
    } finally {
      realtimeHub.isCoordinatorOnline = origIsOnline;
    }
  });

  it('keeps new customer room unassigned on GET /me, waits 5m in PENDING_CLAIM before auto-assign, preserves waiting messages, and resets on coordinator online', async () => {
    const suffix = Date.now().toString().slice(-6);
    const cust2 = await prisma.customer.create({
      data: { phone: `0975${suffix}`, displayName: 'Greeting Flow Customer' },
    });
    customer2Id = cust2.id;
    const cust2Token = await signJwt({ sub: customer2Id, role: 'customer' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });

    const emittedEvents: Array<{ target: string; event: string; payload: unknown }> = [];
    const origEmitToRoom = realtimeHub.emitToRoom.bind(realtimeHub);
    const origEmitToUser = realtimeHub.emitToUser.bind(realtimeHub);
    const origIsOnline = realtimeHub.isCoordinatorOnline.bind(realtimeHub);

    realtimeHub.emitToRoom = (roomId: string, event: string, payload: unknown) => {
      emittedEvents.push({ target: `room:${roomId}`, event, payload });
      origEmitToRoom(roomId, event, payload);
    };
    realtimeHub.emitToUser = (userId: string, event: string, payload: unknown) => {
      emittedEvents.push({ target: `user:${userId}`, event, payload });
      origEmitToUser(userId, event, payload);
    };
    realtimeHub.isCoordinatorOnline = (id: string) => id === coordId;
    setPendingClaimTimeoutMsForTest(80);

    try {
      // 1. Login / GET /api/chat/rooms/me must NOT create PENDING_CLAIM
      const meRes = await fetch(`${baseUrl}/api/chat/rooms/me`, {
        headers: { Authorization: `Bearer ${cust2Token}` },
      });
      const meJson = (await meRes.json()) as {
        success: boolean;
        data?: { id: string; activeAssignment: unknown };
      };
      assert.equal(meRes.status, 200);
      assert.equal(meJson.success, true);
      assert.equal(meJson.data?.activeAssignment, null);
      customer2RoomId = meJson.data!.id;

      const countBeforeMsg = await prisma.coordinatorAssignment.count({
        where: { roomId: customer2RoomId },
      });
      assert.equal(countBeforeMsg, 0);

      // 2. Customer sends greeting + follow-up while coordinator is online -> enters PENDING_CLAIM (not immediate ACTIVE)
      const sendRes = await fetch(`${baseUrl}/api/chat/rooms/${customer2RoomId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cust2Token}`,
        },
        body: JSON.stringify({ content: 'Yêu cầu tư vấn dịch vụ' }),
      });
      assert.equal(sendRes.status, 201);

      const followUpRes = await fetch(`${baseUrl}/api/chat/rooms/${customer2RoomId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cust2Token}`,
        },
        body: JSON.stringify({ content: 'Mình cần chuyển phòng trọ cuối tuần này' }),
      });
      assert.equal(followUpRes.status, 201);

      const pendingAssignment = await prisma.coordinatorAssignment.findFirst({
        where: { roomId: customer2RoomId, status: 'PENDING_CLAIM' },
      });
      assert.ok(pendingAssignment, 'Expected PENDING_CLAIM assignment before timeout');

      // 3. Coordinator claims room -> must see both greeting and follow-up sent during PENDING_CLAIM
      const claimRes = await fetch(`${baseUrl}/api/chat/rooms/${customer2RoomId}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${coordToken}` },
      });
      assert.equal(claimRes.status, 200);

      const coordMsgsRes = await fetch(`${baseUrl}/api/chat/rooms/${customer2RoomId}/messages`, {
        headers: { Authorization: `Bearer ${coordToken}` },
      });
      const coordMsgsJson = (await coordMsgsRes.json()) as {
        success: boolean;
        data?: Array<{ content: string }>;
      };
      assert.equal(coordMsgsRes.status, 200);
      assert.equal(coordMsgsJson.data?.length, 2);

      // 4. coordId releases room while peerCoordId is online -> enters PENDING_CLAIM, then auto-assigns peerCoordId after timeout
      realtimeHub.isCoordinatorOnline = (id: string) => id === coordId || id === peerCoordId;
      const releaseRes = await releaseRoom(customer2RoomId, coordId);
      assert.equal(releaseRes.released, true);

      const immediatePending = await prisma.coordinatorAssignment.findFirst({
        where: { roomId: customer2RoomId, status: 'PENDING_CLAIM' },
      });
      assert.ok(immediatePending, 'Expected PENDING_CLAIM immediately after releaseRoom');

      await new Promise((r) => setTimeout(r, 150));

      const activeAfterTimeout = await prisma.coordinatorAssignment.findFirst({
        where: { roomId: customer2RoomId, status: 'ACTIVE' },
      });
      assert.ok(activeAfterTimeout, 'Expected auto-assign to peerCoordId after timeout');
      assert.equal(activeAfterTimeout.coordinatorId, peerCoordId);

      // 5. peerCoordId releases room while NO coordinator is online -> timeout emits NO_COORDINATOR_ONLINE
      realtimeHub.isCoordinatorOnline = () => false;
      const releaseRes2 = await releaseRoom(customer2RoomId, peerCoordId);
      assert.equal(releaseRes2.released, true);

      await new Promise((r) => setTimeout(r, 150));

      const stillPending = await prisma.coordinatorAssignment.findFirst({
        where: { roomId: customer2RoomId, status: 'PENDING_CLAIM' },
      });
      assert.ok(stillPending, 'Expected room to stay PENDING_CLAIM when no coordinator is online');
      assert.ok(
        emittedEvents.some(
          (e) =>
            e.event === 'chat:assignment_updated' &&
            e.target === `room:${customer2RoomId}` &&
            (e.payload as { waitingReason?: string | null }).waitingReason === 'NO_COORDINATOR_ONLINE'
        ),
        'Expected chat:assignment_updated with NO_COORDINATOR_ONLINE'
      );

      // 6. Coordinator comes back online -> resets 5-minute clock, then auto-assigns after new timeout
      realtimeHub.isCoordinatorOnline = (id: string) => id === coordId;
      const resetCount = await handleCoordinatorOnline();
      assert.ok(resetCount >= 1);

      await new Promise((r) => setTimeout(r, 150));

      const activeAfterOnline = await prisma.coordinatorAssignment.findFirst({
        where: { roomId: customer2RoomId, status: 'ACTIVE' },
      });
      assert.ok(activeAfterOnline, 'Expected auto-assign after coordinator came back online');
      assert.equal(activeAfterOnline.coordinatorId, coordId);
    } finally {
      clearPendingQueueTimers();
      setPendingClaimTimeoutMsForTest(PENDING_CLAIM_AUTO_ASSIGN_DELAY_MS);
      realtimeHub.emitToRoom = origEmitToRoom;
      realtimeHub.emitToUser = origEmitToUser;
      realtimeHub.isCoordinatorOnline = origIsOnline;
    }
  });
});
