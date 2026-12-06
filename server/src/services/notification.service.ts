import {
  AuthPrincipal,
  NotificationDTO,
  NotificationListResponse,
  NotificationRecipientType,
  NotificationType,
  PushPlatform,
  RegisterPushTokenRequest,
  UnregisterPushTokenRequest,
} from '@student-moving/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { dispatchPushToUser } from './push.service';

export function resolveRecipientType(role: AuthPrincipal['role']): NotificationRecipientType {
  return role === 'customer'
    ? NotificationRecipientType.CUSTOMER
    : NotificationRecipientType.STAFF;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapNotificationToDTO(n: any): NotificationDTO {
  return {
    id: n.id,
    recipientType: n.recipientType,
    recipientId: n.recipientId,
    type: n.type,
    title: n.title,
    body: n.body,
    data: (n.data as Record<string, unknown> | null) ?? null,
    isRead: n.isRead,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}

export async function createAndDispatchNotification(input: {
  recipientType: NotificationRecipientType;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  skipPushIfOnline?: boolean;
}): Promise<NotificationDTO> {
  const created = await prisma.notification.create({
    data: {
      recipientType: input.recipientType,
      recipientId: input.recipientId,
      type: input.type,
      title: input.title,
      body: input.body,
      data: (input.data ?? {}) as Prisma.InputJsonValue,
    },
  });

  const dto = mapNotificationToDTO(created);
  const isOnline = realtimeHub.isUserOnline(input.recipientId);
  const isActivelyViewing = realtimeHub.isUserActivelyViewing(input.recipientId);

  if (isOnline) {
    realtimeHub.emitToUser(input.recipientId, 'notification:new', dto);
  }

  if (!isActivelyViewing || !input.skipPushIfOnline) {
    await dispatchPushToUser(input.recipientType, input.recipientId, {
      title: input.title,
      body: input.body,
      data: {
        notificationId: created.id,
        type: input.type,
        ...(input.data ?? {}),
      },
    });
  }

  return dto;
}

export async function listNotificationsForActor(
  actor: AuthPrincipal,
  limit = 30
): Promise<NotificationListResponse> {
  const recipientType = resolveRecipientType(actor.role);
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientType, recipientId: actor.id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
    }),
    prisma.notification.count({
      where: { recipientType, recipientId: actor.id, isRead: false },
    }),
  ]);

  return {
    items: items.map(mapNotificationToDTO),
    unreadCount,
  };
}

export async function markNotificationAsRead(
  notificationId: string,
  actor: AuthPrincipal
): Promise<NotificationDTO | null> {
  const recipientType = resolveRecipientType(actor.role);
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, recipientType, recipientId: actor.id },
  });
  if (!existing) return null;

  if (existing.isRead) {
    return mapNotificationToDTO(existing);
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true, readAt: new Date() },
  });
  return mapNotificationToDTO(updated);
}

export async function markAllNotificationsAsRead(actor: AuthPrincipal): Promise<number> {
  const recipientType = resolveRecipientType(actor.role);
  const result = await prisma.notification.updateMany({
    where: { recipientType, recipientId: actor.id, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return result.count;
}

export async function registerPushTokenForActor(
  actor: AuthPrincipal,
  dto: RegisterPushTokenRequest
): Promise<{ id: string; platform: PushPlatform }> {
  const ownerType = resolveRecipientType(actor.role);
  const tokenStr = dto.tokenOrSubscription?.trim();
  if (!tokenStr) {
    throw new Error('tokenOrSubscription is required');
  }

  const existing = await prisma.devicePushToken.findFirst({
    where: {
      ownerType,
      ownerId: actor.id,
      platform: dto.platform,
      tokenOrSubscription: tokenStr,
    },
  });

  if (existing) {
    const updated = await prisma.devicePushToken.update({
      where: { id: existing.id },
      data: { isActive: true, lastUsedAt: new Date() },
    });
    return { id: updated.id, platform: updated.platform as PushPlatform };
  }

  const created = await prisma.devicePushToken.create({
    data: {
      ownerType,
      ownerId: actor.id,
      platform: dto.platform,
      tokenOrSubscription: tokenStr,
      isActive: true,
    },
  });
  return { id: created.id, platform: created.platform as PushPlatform };
}

export async function unregisterPushTokenForActor(
  actor: AuthPrincipal,
  dto: UnregisterPushTokenRequest
): Promise<number> {
  const ownerType = resolveRecipientType(actor.role);
  const tokenStr = dto.tokenOrSubscription?.trim();
  if (!tokenStr) return 0;

  const result = await prisma.devicePushToken.updateMany({
    where: {
      ownerType,
      ownerId: actor.id,
      tokenOrSubscription: tokenStr,
      ...(dto.platform ? { platform: dto.platform } : {}),
      isActive: true,
    },
    data: { isActive: false },
  });
  return result.count;
}
