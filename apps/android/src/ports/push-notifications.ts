import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  PushNotifications,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import { PushPlatform } from '@student-moving/shared';

interface DeviceBridgeNotifyPlugin {
  showSystemNotification(options: { title: string; body: string }): Promise<{ shown: boolean }>;
}

const DeviceBridgeNotify = registerPlugin<DeviceBridgeNotifyPlugin>('DeviceBridge');

export async function showNativeSystemNotification(title: string, body: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await DeviceBridgeNotify.showSystemNotification({ title, body });
  } catch {
    // Ignore native notification errors
  }
}

export interface RegisteredPushToken {
  platform: PushPlatform;
  tokenOrSubscription: string;
}

export interface IncomingPushPayload {
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}

export interface PushNotificationPort {
  isSupported(): boolean;
  register(vapidPublicKey?: string | null): Promise<RegisteredPushToken | null>;
  onNotificationReceived(handler: (payload: IncomingPushPayload) => void): () => void;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export class CapacitorPushAdapter implements PushNotificationPort {
  isSupported(): boolean {
    return Capacitor.isNativePlatform();
  }

  async register(): Promise<RegisteredPushToken | null> {
    if (!this.isSupported()) return null;

    const permStatus = await PushNotifications.requestPermissions();
    if (permStatus.receive !== 'granted') {
      return null;
    }

    return new Promise<RegisteredPushToken | null>((resolve) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 10000);

      void PushNotifications.addListener('registration', (token: Token) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve({
            platform: PushPlatform.FCM_ANDROID,
            tokenOrSubscription: token.value,
          });
        }
      });

      void PushNotifications.addListener('registrationError', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(null);
        }
      });

      void PushNotifications.register();
    });
  }

  onNotificationReceived(handler: (payload: IncomingPushPayload) => void): () => void {
    const handlePromise = PushNotifications.addListener(
      'pushNotificationReceived',
      (notification: PushNotificationSchema) => {
        const title = notification.title || 'Student Moving';
        const body = notification.body || '';
        void showNativeSystemNotification(title, body);
        handler({
          title: notification.title,
          body: notification.body,
          data: (notification.data as Record<string, unknown>) ?? undefined,
        });
      }
    );

    return () => {
      void handlePromise.then((handle) => handle.remove());
    };
  }
}

export class WebPushAdapter implements PushNotificationPort {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    );
  }

  async register(vapidPublicKey?: string | null): Promise<RegisteredPushToken | null> {
    if (!this.isSupported() || !vapidPublicKey) {
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return null;
    }

    const registration = await navigator.serviceWorker.register('/push-sw.js');
    const existingSub = await registration.pushManager.getSubscription();
    const subscription =
      existingSub ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      }));

    return {
      platform: PushPlatform.WEB_PUSH,
      tokenOrSubscription: JSON.stringify(subscription.toJSON()),
    };
  }

  onNotificationReceived(_handler: (payload: IncomingPushPayload) => void): () => void {
    return () => {};
  }
}

export function createPushNotificationPort(): PushNotificationPort {
  if (Capacitor.isNativePlatform()) {
    return new CapacitorPushAdapter();
  }
  return new WebPushAdapter();
}
