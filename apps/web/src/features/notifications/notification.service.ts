import { createPushNotificationPort, type RegisteredPushToken } from '@student-moving/android';
import { authFetch } from '../../services/http';
import type {
  ApiResponse,
  NotificationDTO,
  NotificationListResponse,
} from '@student-moving/shared';

const ACTIVE_PUSH_TOKEN_KEY = 'student_moving_active_push_token';

async function requestJson<T>(
  url: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await authFetch(url, {
    fallbackToken: token,
    init: {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    },
  });
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success) {
    throw new Error(json.error?.message || `Request failed (${res.status})`);
  }
  return json.data as T;
}

export const notificationService = {
  list(token: string, limit = 30): Promise<NotificationListResponse> {
    return requestJson<NotificationListResponse>(
      `/api/notifications?limit=${limit}`,
      token
    );
  },

  markAsRead(token: string, id: string): Promise<NotificationDTO> {
    return requestJson<NotificationDTO>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      token,
      { method: 'PATCH' }
    );
  },

  markAllAsRead(token: string): Promise<{ updated: number }> {
    return requestJson<{ updated: number }>(
      '/api/notifications/read-all',
      token,
      { method: 'POST' }
    );
  },

  async registerDevicePush(token: string): Promise<RegisteredPushToken | null> {
    try {
      const port = createPushNotificationPort();
      if (!port.isSupported()) return null;

      let vapidPublicKey: string | null = null;
      try {
        const res = await requestJson<{ publicKey: string | null }>(
          '/api/notifications/vapid-public-key',
          token
        );
        vapidPublicKey = res.publicKey;
      } catch {
        vapidPublicKey = null;
      }

      const registered = await port.register(vapidPublicKey);
      if (!registered) return null;

      await requestJson('/api/notifications/push-tokens', token, {
        method: 'POST',
        body: JSON.stringify(registered),
      });

      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ACTIVE_PUSH_TOKEN_KEY, JSON.stringify(registered));
      }

      return registered;
    } catch {
      return null;
    }
  },

  async unregisterDevicePush(token: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(ACTIVE_PUSH_TOKEN_KEY);
    if (!raw) return;

    try {
      const stored = JSON.parse(raw) as RegisteredPushToken;
      await requestJson('/api/notifications/push-tokens', token, {
        method: 'DELETE',
        body: JSON.stringify(stored),
      });
    } catch {
      // Ignore network errors during logout cleanup
    } finally {
      localStorage.removeItem(ACTIVE_PUSH_TOKEN_KEY);
    }
  },
};
