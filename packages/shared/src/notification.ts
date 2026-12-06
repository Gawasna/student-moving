import type {
  NotificationRecipientType,
  NotificationType,
  PushPlatform,
} from './enums.js';

export interface NotificationDTO {
  id: string;
  recipientType: NotificationRecipientType;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  items: NotificationDTO[];
  unreadCount: number;
}

export interface RegisterPushTokenRequest {
  platform: PushPlatform;
  tokenOrSubscription: string;
}

export interface UnregisterPushTokenRequest {
  platform?: PushPlatform;
  tokenOrSubscription: string;
}

export interface DevicePushTokenDTO {
  id: string;
  ownerType: NotificationRecipientType;
  ownerId: string;
  platform: PushPlatform;
  isActive: boolean;
  lastUsedAt: string;
  createdAt: string;
}
