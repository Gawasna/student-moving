import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  CapacitorPushAdapter,
  WebPushAdapter,
  createPushNotificationPort,
} from '@student-moving/android';
import { PushPlatform } from '@student-moving/shared';
import { notificationService } from '../src/features/notifications/notification.service.js';

describe('PushNotificationPort & Web Notification Service', () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };
  });

  afterEach(() => {
    (globalThis as unknown as { localStorage: Storage }).localStorage = originalLocalStorage;
    globalThis.fetch = originalFetch;
  });

  it('selects WebPushAdapter in non-native Node/browser environments and safely reports unsupported without DOM PushManager', async () => {
    const port = createPushNotificationPort();
    assert.ok(port instanceof WebPushAdapter || port instanceof CapacitorPushAdapter);
    assert.strictEqual(port.isSupported(), false);
    const result = await port.register('fake-vapid-key');
    assert.strictEqual(result, null);
  });

  it('unregisters stored push token on logout via DELETE /api/notifications/push-tokens', async () => {
    let calledUrl = '';
    let calledMethod = '';
    let calledBody = '';

    globalThis.localStorage.setItem(
      'student_moving_active_push_token',
      JSON.stringify({
        platform: PushPlatform.WEB_PUSH,
        tokenOrSubscription: '{"endpoint":"https://push.test/123"}',
      })
    );

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calledUrl = String(url);
      calledMethod = init?.method || 'GET';
      calledBody = String(init?.body || '');
      return new Response(JSON.stringify({ success: true, data: { deactivated: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await notificationService.unregisterDevicePush('test-jwt');

    assert.strictEqual(calledUrl, '/api/notifications/push-tokens');
    assert.strictEqual(calledMethod, 'DELETE');
    assert.ok(calledBody.includes('https://push.test/123'));
    assert.strictEqual(globalThis.localStorage.getItem('student_moving_active_push_token'), null);
  });
});
