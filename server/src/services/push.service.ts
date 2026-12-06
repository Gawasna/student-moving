import webpush from 'web-push';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { NotificationRecipientType, PushPlatform } from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface WebPushSender {
  send(subscriptionJson: string, payload: PushPayload): Promise<void>;
}

export interface FcmPushSender {
  send(token: string, payload: PushPayload): Promise<void>;
}

function isTokenInvalidError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { statusCode?: number; code?: string; message?: string };
  if (anyErr.statusCode === 410 || anyErr.statusCode === 404) {
    return true;
  }
  if (
    anyErr.code === 'messaging/registration-token-not-registered' ||
    anyErr.code === 'messaging/invalid-registration-token' ||
    anyErr.code === 'UNREGISTERED'
  ) {
    return true;
  }
  return false;
}

let vapidConfigured = false;
function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  if (!ENV.VAPID_PUBLIC_KEY || !ENV.VAPID_PRIVATE_KEY) {
    return false;
  }
  webpush.setVapidDetails(ENV.VAPID_SUBJECT, ENV.VAPID_PUBLIC_KEY, ENV.VAPID_PRIVATE_KEY);
  vapidConfigured = true;
  return true;
}

let firebaseInitialized = false;
function ensureFirebaseConfigured(): boolean {
  if (firebaseInitialized) return true;
  if (!ENV.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return false;
  }
  try {
    if (getApps().length === 0) {
      const serviceAccount = JSON.parse(ENV.FIREBASE_SERVICE_ACCOUNT_JSON);
      initializeApp({
        credential: cert(serviceAccount),
      });
    }
    firebaseInitialized = true;
    return true;
  } catch (err) {
    console.warn('[PushService] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err);
    return false;
  }
}

const defaultWebPushSender: WebPushSender = {
  async send(subscriptionJson: string, payload: PushPayload): Promise<void> {
    if (!ensureVapidConfigured()) return;
    const subscription = JSON.parse(subscriptionJson) as webpush.PushSubscription;
    await webpush.sendNotification(subscription, JSON.stringify(payload));
  },
};

const defaultFcmSender: FcmPushSender = {
  async send(token: string, payload: PushPayload): Promise<void> {
    if (!ensureFirebaseConfigured()) return;
    const stringData: Record<string, string> = {};
    if (payload.data) {
      for (const [k, v] of Object.entries(payload.data)) {
        stringData[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }
    await getMessaging().send({
      token,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: stringData,
    });
  },
};

let activeWebPushSender: WebPushSender = defaultWebPushSender;
let activeFcmSender: FcmPushSender = defaultFcmSender;

export function setPushSendersForTest(overrides: {
  webPush?: WebPushSender;
  fcm?: FcmPushSender;
}): void {
  if (overrides.webPush) activeWebPushSender = overrides.webPush;
  if (overrides.fcm) activeFcmSender = overrides.fcm;
}

export function resetPushSenders(): void {
  activeWebPushSender = defaultWebPushSender;
  activeFcmSender = defaultFcmSender;
}

export async function dispatchPushToUser(
  ownerType: NotificationRecipientType,
  ownerId: string,
  payload: PushPayload
): Promise<{ sent: number; deactivated: number }> {
  const tokens = await prisma.devicePushToken.findMany({
    where: {
      ownerType,
      ownerId,
      isActive: true,
    },
  });

  let sent = 0;
  let deactivated = 0;

  for (const record of tokens) {
    try {
      if (record.platform === PushPlatform.WEB_PUSH) {
        await activeWebPushSender.send(record.tokenOrSubscription, payload);
      } else {
        await activeFcmSender.send(record.tokenOrSubscription, payload);
      }
      sent += 1;
      await prisma.devicePushToken.update({
        where: { id: record.id },
        data: { lastUsedAt: new Date() },
      });
    } catch (err) {
      if (isTokenInvalidError(err)) {
        deactivated += 1;
        await prisma.devicePushToken.update({
          where: { id: record.id },
          data: { isActive: false },
        });
      } else {
        console.warn(`[PushService] Failed sending push to token ${record.id}:`, err);
      }
    }
  }

  return { sent, deactivated };
}
