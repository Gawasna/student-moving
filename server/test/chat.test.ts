import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';
import { ENV } from '../src/config/env';
import { autoConfirmExpiredCompletedJobs } from '../src/services/job-mutation.service';
import {
  BookingStatus,
  ChatRefType,
  JobStatus,
  signJwt,
} from '@student-moving/shared';

describe('API Integration: Chat Service, History Isolation & Job Closure', () => {
  let server: http.Server;
  let baseUrl: string;

  let customerId: string;
  let otherCustomerId: string;
  let staffId: string;
  let coordinatorId: string;
  let bookingId: string;
  let otherBookingId: string;
  let jobId: string;
  let roomId: string;

  let customerToken: string;
  let staffToken: string;
  let coordinatorToken: string;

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
      data: { phone: `0971${suffix}`, displayName: 'Chat Customer' },
    });
    customerId = customer.id;

    const otherCustomer = await prisma.customer.create({
      data: { phone: `0972${suffix}`, displayName: 'Other Customer' },
    });
    otherCustomerId = otherCustomer.id;

    const staff = await prisma.staff.create({
      data: { phone: `0973${suffix}`, displayName: 'Chat Staff', role: 'STAFF' },
    });
    staffId = staff.id;

    const coord = await prisma.staff.create({
      data: { phone: `0974${suffix}`, displayName: 'Chat Coordinator', role: 'COORDINATOR' },
    });
    coordinatorId = coord.id;

    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress: 'KTX Khu A',
        dropoffAddress: 'KTX Khu B',
        estimatedVolume: 3.5,
        preferredTime: new Date(),
        status: BookingStatus.CONVERTED,
      },
    });
    bookingId = booking.id;

    const otherBooking = await prisma.booking.create({
      data: {
        customerId: otherCustomerId,
        pickupAddress: 'Q1',
        dropoffAddress: 'Q7',
        estimatedVolume: 2,
        preferredTime: new Date(),
        status: BookingStatus.CREATED,
      },
    });
    otherBookingId = otherBooking.id;

    const job = await prisma.job.create({
      data: {
        bookingId,
        assignedStaffId: staffId,
        scheduledAt: new Date(),
        status: JobStatus.ASSIGNED,
      },
    });
    jobId = job.id;

    customerToken = await signJwt({ sub: customerId, role: 'customer' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    staffToken = await signJwt({ sub: staffId, role: 'staff' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
    coordinatorToken = await signJwt({ sub: coordinatorId, role: 'coordinator' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });
  });

  after(async () => {
    await prisma.notification.deleteMany({
      where: { recipientId: { in: [customerId, staffId, coordinatorId] } },
    });
    if (roomId) {
      await prisma.chatRoom.delete({ where: { id: roomId } }).catch(() => {});
    }
    await prisma.job.deleteMany({ where: { id: jobId } });
    await prisma.booking.deleteMany({ where: { id: { in: [bookingId, otherBookingId] } } });
    await prisma.staff.deleteMany({ where: { id: { in: [staffId, coordinatorId] } } });
    await prisma.customer.deleteMany({ where: { id: { in: [customerId, otherCustomerId] } } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('creates 1 single room per customer and isolates pre-join history from newly assigned staff', async () => {
    const res1 = await fetch(`${baseUrl}/api/chat/rooms/me`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(res1.status, 200);
    const body1 = (await res1.json()) as { data: { id: string } };
    roomId = body1.data.id;

    const res2 = await fetch(`${baseUrl}/api/chat/rooms/me`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    const body2 = (await res2.json()) as { data: { id: string } };
    assert.strictEqual(body2.data.id, roomId);

    // Customer sends a pre-booking message BEFORE staff is unlocked
    const msgRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({ content: 'Tin nhắn riêng tư trước khi có nhân viên' }),
    });
    assert.strictEqual(msgRes.status, 201);

    // Ensure small timestamp gap so accessFromAt is strictly after pre-join message
    await new Promise((r) => setTimeout(r, 25));

    // Coordinator assigns/reassigns staff -> unlocks staff membership with accessFromAt = now()
    const assignRes = await fetch(`${baseUrl}/api/jobs/${jobId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({ staffId }),
    });
    assert.strictEqual(assignRes.status, 200);

    // Staff lists messages: must NOT see pre-join message
    const staffMsgsBefore = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(staffMsgsBefore.status, 200);
    const staffMsgsBody = (await staffMsgsBefore.json()) as { data: Array<{ content: string }> };
    assert.strictEqual(staffMsgsBody.data.length, 0);

    // Staff sends a message + mentions valid booking
    const staffSendRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        content: 'Em đang tới điểm nhận đồ ạ',
        refType: ChatRefType.BOOKING,
        refId: bookingId,
      }),
    });
    assert.strictEqual(staffSendRes.status, 201);

    // Reject mentioning another customer's booking
    const crossMentionRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        content: 'Cross booking test',
        refType: ChatRefType.BOOKING,
        refId: otherBookingId,
      }),
    });
    assert.strictEqual(crossMentionRes.status, 403);
  });

  it('locks staff chat on CLOSED and resets accessFromAt when reopened by Coordinator', async () => {
    // Move job directly to COMPLETED in DB to test closure flow
    await prisma.job.update({
      where: { id: jobId },
      data: { status: JobStatus.COMPLETED, completedAt: new Date() },
    });

    // Staff can still chat when job is COMPLETED
    const duringCompletedRes = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ content: 'Em đã giao xong, nhờ anh/chị xác nhận ạ' }),
    });
    assert.strictEqual(duringCompletedRes.status, 201);

    // Customer confirms completion -> CLIENT_CONFIRMED
    const confirmRes = await fetch(`${baseUrl}/api/jobs/${jobId}/confirm-completion`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(confirmRes.status, 200);

    // Coordinator closes job -> CLOSED (locks staff membership immediately)
    const closeRes = await fetch(`${baseUrl}/api/jobs/${jobId}/close`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.strictEqual(closeRes.status, 200);

    // Staff is blocked from sending or reading
    const blockedSend = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({ content: 'Tin nhắn sau khi đã đóng' }),
    });
    assert.strictEqual(blockedSend.status, 403);

    // Customer sends a message while job is CLOSED
    await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({ content: 'Tin nhắn lúc đơn đang đóng' }),
    });

    await new Promise((r) => setTimeout(r, 25));

    // Coordinator reopens job with mandatory reason
    const reopenRes = await fetch(`${baseUrl}/api/jobs/${jobId}/reopen`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${coordinatorToken}`,
      },
      body: JSON.stringify({
        targetStatus: JobStatus.IN_PROGRESS,
        reopenedReason: 'Khách báo cần kiểm tra lại thùng đồ',
      }),
    });
    assert.strictEqual(reopenRes.status, 200);

    // Staff regains access, but cannot read messages sent before reopen (including during CLOSED)
    const afterReopenMsgs = await fetch(`${baseUrl}/api/chat/rooms/${roomId}/messages`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(afterReopenMsgs.status, 200);
    const afterBody = (await afterReopenMsgs.json()) as { data: Array<{ content: string }> };
    assert.strictEqual(afterBody.data.length, 0);
  });

  it('auto-confirms COMPLETED jobs older than 48 hours', async () => {
    const fiftyHoursAgo = new Date(Date.now() - 50 * 60 * 60 * 1000);
    await prisma.job.update({
      where: { id: jobId },
      data: { status: JobStatus.COMPLETED, completedAt: fiftyHoursAgo },
    });

    const count = await autoConfirmExpiredCompletedJobs(new Date(), 48);
    assert.ok(count >= 1);

    const refreshed = await prisma.job.findUnique({ where: { id: jobId } });
    assert.strictEqual(refreshed?.status, JobStatus.CLIENT_CONFIRMED);
  });
});
