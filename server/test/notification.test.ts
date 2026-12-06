import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';
import { ENV } from '../src/config/env';
import {
  resetPushSenders,
  setPushSendersForTest,
} from '../src/services/push.service';
import {
  NotificationRecipientType,
  NotificationType,
  PushPlatform,
  signJwt,
} from '@student-moving/shared';
import { createAndDispatchNotification } from '../src/services/notification.service';

describe('API Integration: Notification Service & Push Provider Adapters', () => {
  let server: http.Server;
  let baseUrl: string;

  let customerId: string;
  let customerToken: string;
  const sentWebPush: string[] = [];
  const sentFcm: string[] = [];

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
      data: { phone: `0951${suffix}`, displayName: 'Notify Customer' },
    });
    customerId = customer.id;

    customerToken = await signJwt({ sub: customerId, role: 'customer' }, ENV.AUTH_SECRET, {
      expiresInSeconds: 3600,
    });

    setPushSendersForTest({
      webPush: {
        async send(sub) {
          if (sub.includes('expired')) {
            const err = new Error('Gone') as Error & { statusCode: number };
            err.statusCode = 410;
            throw err;
          }
          sentWebPush.push(sub);
        },
      },
      fcm: {
        async send(token) {
          if (token === 'invalid-fcm-token') {
            const err = new Error('Unregistered') as Error & { code: string };
            err.code = 'messaging/registration-token-not-registered';
            throw err;
          }
          sentFcm.push(token);
        },
      },
    });
  });

  after(async () => {
    resetPushSenders();
    await prisma.devicePushToken.deleteMany({ where: { ownerId: customerId } });
    await prisma.notification.deleteMany({ where: { recipientId: customerId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('registers push tokens, dispatches notifications, deactivates expired tokens, and marks read', async () => {
    // Register valid and expired Web Push + invalid FCM token
    await fetch(`${baseUrl}/api/notifications/push-tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        platform: PushPlatform.WEB_PUSH,
        tokenOrSubscription: JSON.stringify({ endpoint: 'https://push.test/valid' }),
      }),
    });

    await fetch(`${baseUrl}/api/notifications/push-tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        platform: PushPlatform.WEB_PUSH,
        tokenOrSubscription: JSON.stringify({ endpoint: 'https://push.test/expired' }),
      }),
    });

    await fetch(`${baseUrl}/api/notifications/push-tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        platform: PushPlatform.FCM_ANDROID,
        tokenOrSubscription: 'invalid-fcm-token',
      }),
    });

    const created = await createAndDispatchNotification({
      recipientType: NotificationRecipientType.CUSTOMER,
      recipientId: customerId,
      type: NotificationType.NEW_MESSAGE,
      title: 'Tin nhắn mới',
      body: 'Điều phối viên đã phản hồi',
      data: { roomId: 'room-1' },
    });

    assert.strictEqual(sentWebPush.length, 1);
    assert.strictEqual(sentFcm.length, 0);

    // Expired/unregistered tokens must be deactivated automatically
    const activeTokens = await prisma.devicePushToken.findMany({
      where: { ownerId: customerId, isActive: true },
    });
    assert.strictEqual(activeTokens.length, 1);

    // List notifications & mark read
    const listRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string }>; unreadCount: number };
    };
    assert.strictEqual(listBody.data.unreadCount, 1);

    const readRes = await fetch(`${baseUrl}/api/notifications/${created.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(readRes.status, 200);

    const readAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.strictEqual(readAllRes.status, 200);

    // Unregister remaining token on logout
    const delRes = await fetch(`${baseUrl}/api/notifications/push-tokens`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        platform: PushPlatform.WEB_PUSH,
        tokenOrSubscription: JSON.stringify({ endpoint: 'https://push.test/valid' }),
      }),
    });
    assert.strictEqual(delRes.status, 200);
    const delBody = (await delRes.json()) as { data: { deactivated: number } };
    assert.strictEqual(delBody.data.deactivated, 1);
  });
});
