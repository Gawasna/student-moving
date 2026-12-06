import {
  AuthPrincipal,
  ChatContextCardSnapshot,
  ChatMessageDTO,
  ChatMessagePageDTO,
  ChatMessageType,
  ChatReadReceiptEvent,
  ChatRefType,
  ChatRoomDTO,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  RoomMemberType,
  RoomMembershipDTO,
  RoomMembershipStatus,
  SendChatMessageRequest,
  isStaffChatAllowedForJobStatus,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { attachChatMediaAssetToMessage, getUploadPolicyConfig, UploadPolicyError } from './upload-policy.service';
import { createAndDispatchNotification } from './notification.service';
import {
  autoCompleteAssignmentsIfNoOpenOrders,
  ensurePendingAssignment,
} from './coordinator-queue.service';
import { JobMutationError } from './job-mutation.service';

function toMemberType(role: AuthPrincipal['role']): RoomMemberType {
  if (role === 'customer') return RoomMemberType.CUSTOMER;
  if (role === 'coordinator') return RoomMemberType.COORDINATOR;
  return RoomMemberType.STAFF;
}

function toSenderType(role: AuthPrincipal['role']): ChatSenderType {
  if (role === 'customer') return ChatSenderType.CUSTOMER;
  if (role === 'coordinator') return ChatSenderType.COORDINATOR;
  return ChatSenderType.STAFF;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapMembershipToDTO(m: any): RoomMembershipDTO {
  return {
    id: m.id,
    roomId: m.roomId,
    memberType: m.memberType,
    memberId: m.memberId,
    jobId: m.jobId ?? null,
    status: m.status,
    accessFromAt: m.accessFromAt.toISOString(),
    accessFromMessageId: m.accessFromMessageId ?? null,
    lastReadAt: m.lastReadAt ? m.lastReadAt.toISOString() : null,
    lastReadMessageId: m.lastReadMessageId ?? null,
    revokedAt: m.revokedAt ? m.revokedAt.toISOString() : null,
  };
}

export async function getOrCreateCustomerRoom(customerId: string): Promise<ChatRoomDTO> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, displayName: true },
  });

  if (!customer) {
    throw new JobMutationError(404, 'NOT_FOUND', `Customer ${customerId} not found`);
  }

  let room = await prisma.chatRoom.findUnique({
    where: { customerId },
  });

  if (!room) {
    room = await prisma.chatRoom.create({
      data: { customerId },
    });
  }

  // Ensure customer always has an active membership in their own room
  const existingCustomerMembership = await prisma.roomMembership.findFirst({
    where: {
      roomId: room.id,
      memberType: RoomMemberType.CUSTOMER,
      memberId: customerId,
    },
  });

  if (!existingCustomerMembership) {
    await prisma.roomMembership.create({
      data: {
        roomId: room.id,
        memberType: RoomMemberType.CUSTOMER,
        memberId: customerId,
        status: RoomMembershipStatus.ACTIVE,
        accessFromAt: room.createdAt,
      },
    });
  } else if (existingCustomerMembership.status !== RoomMembershipStatus.ACTIVE) {
    await prisma.roomMembership.update({
      where: { id: existingCustomerMembership.id },
      data: { status: RoomMembershipStatus.ACTIVE, revokedAt: null },
    });
  }

  const assignment = await ensurePendingAssignment(room.id);
  const [myMembership, latestPeerRead] = await Promise.all([
    prisma.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.CUSTOMER,
        memberId: customerId,
        status: RoomMembershipStatus.ACTIVE,
      },
    }),
    prisma.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: { in: [RoomMemberType.COORDINATOR, RoomMemberType.STAFF] },
        status: RoomMembershipStatus.ACTIVE,
        lastReadAt: { not: null },
      },
      orderBy: { lastReadAt: 'desc' },
      select: { lastReadAt: true },
    }),
  ]);

  const unreadCount = await prisma.chatMessage.count({
    where: {
      roomId: room.id,
      senderType: { not: ChatSenderType.CUSTOMER },
      ...(myMembership?.lastReadAt ? { createdAt: { gt: myMembership.lastReadAt } } : {}),
    },
  });

  return {
    id: room.id,
    customerId: room.customerId,
    customerName: customer.displayName,
    status: room.status as ChatRoomDTO['status'],
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    activeAssignment: assignment,
    myMembership: myMembership ? mapMembershipToDTO(myMembership) : null,
    peerLastReadAt: latestPeerRead?.lastReadAt ? latestPeerRead.lastReadAt.toISOString() : null,
    unreadCount,
  };
}

export async function getActiveMembershipForActor(
  roomId: string,
  actor: AuthPrincipal
): Promise<{
  room: { id: string; customerId: string };
  effectiveAccessFromAt: Date;
  membership: RoomMembershipDTO;
}> {
  const room = await prisma.chatRoom.findUnique({
    where: { id: roomId },
    select: { id: true, customerId: true },
  });

  if (!room) {
    throw new JobMutationError(404, 'NOT_FOUND', `ChatRoom ${roomId} not found`);
  }

  const memberType = toMemberType(actor.role);
  const activeMemberships = await prisma.roomMembership.findMany({
    where: {
      roomId,
      memberType,
      memberId: actor.id,
      status: RoomMembershipStatus.ACTIVE,
    },
    orderBy: { accessFromAt: 'desc' },
  });

  if (activeMemberships.length === 0) {
    throw new JobMutationError(
      403,
      'CHAT_ACCESS_DENIED',
      'Bạn không có quyền truy cập phòng chat này hoặc quyền trò chuyện đã bị khóa.'
    );
  }

  // For staff with multiple concurrent active jobs, use the earliest active accessFromAt
  // across currently active memberships; single job uses its own accessFromAt.
  let effectiveAccessFromAt = activeMemberships[0].accessFromAt;
  if (memberType === RoomMemberType.STAFF) {
    for (const m of activeMemberships) {
      if (m.accessFromAt < effectiveAccessFromAt) {
        effectiveAccessFromAt = m.accessFromAt;
      }
    }
  } else {
    effectiveAccessFromAt = new Date(0);
  }

  return {
    room,
    effectiveAccessFromAt,
    membership: mapMembershipToDTO(activeMemberships[0]),
  };
}

export async function listRoomsForActor(actor: AuthPrincipal): Promise<ChatRoomDTO[]> {
  if (actor.role === 'customer') {
    const myRoom = await getOrCreateCustomerRoom(actor.id);
    return [myRoom];
  }

  const memberType = toMemberType(actor.role);
  const memberships = await prisma.roomMembership.findMany({
    where: {
      memberType,
      memberId: actor.id,
      status: RoomMembershipStatus.ACTIVE,
    },
    include: {
      room: {
        include: {
          customer: { select: { displayName: true } },
          coordinatorAssignments: {
            where: {
              status: {
                in: [CoordinatorAssignmentStatus.ACTIVE, CoordinatorAssignmentStatus.PENDING_CLAIM],
              },
            },
            include: { coordinator: { select: { displayName: true } } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          memberships: {
            where: {
              memberType: RoomMemberType.CUSTOMER,
              status: RoomMembershipStatus.ACTIVE,
            },
            select: { lastReadAt: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const seenRoomIds = new Set<string>();
  const rooms: ChatRoomDTO[] = [];

  for (const m of memberships) {
    if (seenRoomIds.has(m.roomId)) continue;
    seenRoomIds.add(m.roomId);
    const activeAssign = m.room.coordinatorAssignments[0] ?? null;
    const customerReadAt = m.room.memberships[0]?.lastReadAt ?? null;
    rooms.push({
      id: m.room.id,
      customerId: m.room.customerId,
      customerName: m.room.customer.displayName,
      status: m.room.status as ChatRoomDTO['status'],
      createdAt: m.room.createdAt.toISOString(),
      updatedAt: m.room.updatedAt.toISOString(),
      activeAssignment: activeAssign
        ? {
            id: activeAssign.id,
            roomId: activeAssign.roomId,
            coordinatorId: activeAssign.coordinatorId ?? null,
            coordinatorName: activeAssign.coordinator?.displayName ?? null,
            status: activeAssign.status as CoordinatorAssignmentStatus,
            priorityScore: activeAssign.priorityScore,
            claimedAt: activeAssign.claimedAt ? activeAssign.claimedAt.toISOString() : null,
            releasedAt: activeAssign.releasedAt ? activeAssign.releasedAt.toISOString() : null,
            createdAt: activeAssign.createdAt.toISOString(),
            updatedAt: activeAssign.updatedAt.toISOString(),
          }
        : null,
      myMembership: mapMembershipToDTO(m),
      peerLastReadAt: customerReadAt ? customerReadAt.toISOString() : null,
    });
  }

  return rooms;
}

async function hydrateMessageDTOs(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  messages: any[]
): Promise<ChatMessageDTO[]> {
  if (messages.length === 0) return [];

  const bookingIds = Array.from(
    new Set(
      messages
        .filter((m) => m.refType === ChatRefType.BOOKING && m.refId)
        .map((m) => m.refId as string)
    )
  );
  const jobIds = Array.from(
    new Set(
      messages
        .filter((m) => m.refType === ChatRefType.JOB && m.refId)
        .map((m) => m.refId as string)
    )
  );

  const customerSenderIds = Array.from(
    new Set(
      messages
        .filter((m) => m.senderType === ChatSenderType.CUSTOMER && m.senderId)
        .map((m) => m.senderId as string)
    )
  );
  const staffSenderIds = Array.from(
    new Set(
      messages
        .filter(
          (m) =>
            (m.senderType === ChatSenderType.COORDINATOR || m.senderType === ChatSenderType.STAFF) &&
            m.senderId
        )
        .map((m) => m.senderId as string)
    )
  );

  const [bookings, jobs, customers, staffList] = await Promise.all([
    bookingIds.length > 0
      ? prisma.booking.findMany({ where: { id: { in: bookingIds } } })
      : Promise.resolve([]),
    jobIds.length > 0
      ? prisma.job.findMany({
          where: { id: { in: jobIds } },
          include: { booking: true },
        })
      : Promise.resolve([]),
    customerSenderIds.length > 0
      ? prisma.customer.findMany({
          where: { id: { in: customerSenderIds } },
          select: { id: true, displayName: true },
        })
      : Promise.resolve([]),
    staffSenderIds.length > 0
      ? prisma.staff.findMany({
          where: { id: { in: staffSenderIds } },
          select: { id: true, displayName: true },
        })
      : Promise.resolve([]),
  ]);

  const bookingMap = new Map(bookings.map((b) => [b.id, b]));
  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  const customerNameMap = new Map(customers.map((c) => [c.id, c.displayName]));
  const staffNameMap = new Map(staffList.map((s) => [s.id, s.displayName]));

  return messages.map((m) => {
    let contextSnapshot: ChatContextCardSnapshot | null = null;
    if (m.refType === ChatRefType.BOOKING && m.refId) {
      const b = bookingMap.get(m.refId);
      if (b) {
        contextSnapshot = {
          refType: ChatRefType.BOOKING,
          refId: b.id,
          status: b.status as ChatContextCardSnapshot['status'],
          pickupAddress: b.pickupAddress,
          dropoffAddress: b.dropoffAddress,
          scheduledOrPreferredAt: b.preferredTime.toISOString(),
          estimatedPrice: b.estimatedPrice,
          finalPrice: b.finalPrice,
        };
      }
    } else if (m.refType === ChatRefType.JOB && m.refId) {
      const j = jobMap.get(m.refId);
      if (j) {
        contextSnapshot = {
          refType: ChatRefType.JOB,
          refId: j.id,
          status: j.status as ChatContextCardSnapshot['status'],
          pickupAddress: j.booking?.pickupAddress,
          dropoffAddress: j.booking?.dropoffAddress,
          scheduledOrPreferredAt: j.scheduledAt.toISOString(),
          estimatedPrice: j.booking?.estimatedPrice ?? null,
          finalPrice: j.booking?.finalPrice ?? null,
        };
      }
    }

    const senderName =
      m.senderId && m.senderType === ChatSenderType.CUSTOMER
        ? customerNameMap.get(m.senderId) ?? null
        : m.senderId && (m.senderType === ChatSenderType.COORDINATOR || m.senderType === ChatSenderType.STAFF)
          ? staffNameMap.get(m.senderId) ?? null
          : null;

    return {
      id: m.id,
      roomId: m.roomId,
      senderType: m.senderType,
      senderId: m.senderId ?? null,
      senderName,
      messageType: m.messageType,
      content: m.content,
      refType: m.refType ?? null,
      refId: m.refId ?? null,
      attachmentKey: m.attachmentKey ?? null,
      thumbnailKey: m.thumbnailKey ?? null,
      attachmentMime: m.attachmentMime ?? null,
      attachmentSize: m.attachmentSize ?? null,
      attachmentWidth: m.attachmentWidth ?? null,
      attachmentHeight: m.attachmentHeight ?? null,
      attachmentPurgedAt: m.attachmentPurgedAt ? m.attachmentPurgedAt.toISOString() : null,
      contextSnapshot,
      createdAt: m.createdAt.toISOString(),
    };
  });
}

export async function listRoomMessages(
  roomId: string,
  actor: AuthPrincipal,
  limit = 50,
  beforeMessageId?: string
): Promise<ChatMessagePageDTO> {
  const { effectiveAccessFromAt } = await getActiveMembershipForActor(roomId, actor);
  const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? limit : 50, 1), 200);

  let cursorFilter: Record<string, unknown> | undefined;
  if (beforeMessageId) {
    const refMsg = await prisma.chatMessage.findFirst({
      where: { id: beforeMessageId, roomId },
      select: { id: true, createdAt: true },
    });
    if (refMsg) {
      cursorFilter = {
        OR: [
          { createdAt: { lt: refMsg.createdAt } },
          { createdAt: refMsg.createdAt, id: { lt: refMsg.id } },
        ],
      };
    }
  }

  const rows = await prisma.chatMessage.findMany({
    where: {
      roomId,
      ...(actor.role === 'staff' ? { createdAt: { gte: effectiveAccessFromAt } } : {}),
      ...(cursorFilter ?? {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: safeLimit + 1,
  });

  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit).reverse();
  const items = await hydrateMessageDTOs(pageRows);
  const nextCursor = hasMore && items.length > 0 ? items[0].id : null;

  return {
    items,
    hasMore,
    nextCursor,
  };
}

export async function sendRoomMessage(
  roomId: string,
  actor: AuthPrincipal,
  payload: SendChatMessageRequest
): Promise<ChatMessageDTO> {
  const { room } = await getActiveMembershipForActor(roomId, actor);

  const content = typeof payload.content === 'string' ? payload.content.trim() : '';
  const refType = payload.refType ?? null;
  const refId = payload.refId ?? null;
  const attachmentKey =
    typeof payload.attachmentKey === 'string' && payload.attachmentKey.trim()
      ? payload.attachmentKey.trim()
      : null;
  const thumbnailKey =
    typeof payload.thumbnailKey === 'string' && payload.thumbnailKey.trim()
      ? payload.thumbnailKey.trim()
      : null;
  const attachmentMime =
    typeof payload.attachmentMime === 'string' && payload.attachmentMime.trim()
      ? payload.attachmentMime.trim()
      : null;
  const attachmentSize =
    typeof payload.attachmentSize === 'number' && Number.isFinite(payload.attachmentSize)
      ? payload.attachmentSize
      : null;
  const attachmentWidth =
    typeof payload.attachmentWidth === 'number' &&
    Number.isFinite(payload.attachmentWidth) &&
    payload.attachmentWidth > 0
      ? Math.round(payload.attachmentWidth)
      : null;
  const attachmentHeight =
    typeof payload.attachmentHeight === 'number' &&
    Number.isFinite(payload.attachmentHeight) &&
    payload.attachmentHeight > 0
      ? Math.round(payload.attachmentHeight)
      : null;

  const messageType =
    payload.messageType ??
    (attachmentKey
      ? ChatMessageType.IMAGE
      : refType && refId
        ? ChatMessageType.CONTEXT_CARD
        : ChatMessageType.TEXT);

  if (!content && !(refType && refId) && !attachmentKey) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Nội dung tin nhắn không được để trống.');
  }

  if (attachmentKey && !attachmentKey.startsWith(`evidences/chat/${roomId}/`)) {
    throw new JobMutationError(
      403,
      'INVALID_ATTACHMENT_KEY',
      'Tệp đính kèm không thuộc phòng chat này.'
    );
  }
  if (thumbnailKey && !thumbnailKey.startsWith(`evidences/chat/${roomId}/`)) {
    throw new JobMutationError(
      403,
      'INVALID_ATTACHMENT_KEY',
      'Ảnh thu nhỏ đính kèm không thuộc phòng chat này.'
    );
  }

  if (refType && refId) {
    if (refType === ChatRefType.BOOKING) {
      const booking = await prisma.booking.findUnique({ where: { id: refId } });
      if (!booking || booking.customerId !== room.customerId) {
        throw new JobMutationError(
          403,
          'INVALID_CONTEXT_REF',
          'Booking được đính kèm không thuộc khách hàng của phòng chat này.'
        );
      }
    } else if (refType === ChatRefType.JOB) {
      const job = await prisma.job.findUnique({
        where: { id: refId },
        include: { booking: { select: { customerId: true } } },
      });
      if (!job || job.booking.customerId !== room.customerId) {
        throw new JobMutationError(
          403,
          'INVALID_CONTEXT_REF',
          'Job được đính kèm không thuộc khách hàng của phòng chat này.'
        );
      }
      if (actor.role === 'staff' && job.assignedStaffId !== actor.id) {
        throw new JobMutationError(
          403,
          'INVALID_CONTEXT_REF',
          'Nhân viên chỉ được đính kèm Job do mình phụ trách.'
        );
      }
    }
  }

  if (actor.role === 'customer' && attachmentKey && getUploadPolicyConfig().enforce) {
    const existingAsset = await prisma.chatMediaAsset.findUnique({
      where: { storageKey: attachmentKey },
      select: { customerId: true, status: true },
    });
    if (existingAsset && existingAsset.customerId === actor.id && existingAsset.status === 'PURGED') {
      throw new UploadPolicyError(
        410,
        'ATTACHMENT_EXPIRED',
        'Uploaded attachment has expired or was purged. Please upload the image again.'
      );
    }
  }

  const created = await prisma.chatMessage.create({
    data: {
      roomId,
      senderType: toSenderType(actor.role),
      senderId: actor.id,
      messageType,
      content:
        content ||
        (attachmentKey
          ? 'Đã gửi hình ảnh'
          : refType === ChatRefType.BOOKING
            ? 'Đính kèm đơn đặt chỗ'
            : 'Đính kèm công việc'),
      refType,
      refId,
      attachmentKey,
      thumbnailKey,
      attachmentMime,
      attachmentSize,
      attachmentWidth,
      attachmentHeight,
    },
  });

  if (actor.role === 'customer') {
    if (attachmentKey && getUploadPolicyConfig().enforce) {
      await attachChatMediaAssetToMessage({
        customerId: actor.id,
        storageKey: attachmentKey,
        messageId: created.id,
      });
    }
    await ensurePendingAssignment(roomId);
  }

  const [dto] = await hydrateMessageDTOs([created]);
  dto.senderName = actor.displayName;

  realtimeHub.emitToRoom(roomId, 'chat:message', dto);

  // Dispatch Notification (NEW_MESSAGE) to other active members
  const otherMembers = await prisma.roomMembership.findMany({
    where: {
      roomId,
      status: RoomMembershipStatus.ACTIVE,
      NOT: { memberId: actor.id },
    },
    select: { memberType: true, memberId: true },
  });

  const notifiedIds = new Set<string>();
  for (const m of otherMembers) {
    if (notifiedIds.has(m.memberId)) continue;
    notifiedIds.add(m.memberId);

    const recipientType =
      m.memberType === RoomMemberType.CUSTOMER
        ? NotificationRecipientType.CUSTOMER
        : NotificationRecipientType.STAFF;

    await createAndDispatchNotification({
      recipientType,
      recipientId: m.memberId,
      type: NotificationType.NEW_MESSAGE,
      title: `Tin nhắn mới từ ${actor.displayName}`,
      body: dto.content.slice(0, 120),
      data: { roomId, messageId: dto.id },
      skipPushIfOnline: true,
    });
  }

  return dto;
}

export async function markRoomAsRead(
  roomId: string,
  actor: AuthPrincipal
): Promise<ChatReadReceiptEvent> {
  const { membership, effectiveAccessFromAt } = await getActiveMembershipForActor(roomId, actor);
  const now = new Date();
  const latestMessage = await prisma.chatMessage.findFirst({
    where: {
      roomId,
      createdAt: { gte: effectiveAccessFromAt },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

  await prisma.roomMembership.update({
    where: { id: membership.id },
    data: {
      lastReadAt: now,
      lastReadMessageId: latestMessage?.id ?? null,
    },
  });

  const receipt: ChatReadReceiptEvent = {
    roomId,
    readerType: toSenderType(actor.role),
    readerId: actor.id,
    lastReadAt: now.toISOString(),
    lastReadMessageId: latestMessage?.id ?? null,
  };

  realtimeHub.emitToRoom(roomId, 'chat:read', receipt);
  return receipt;
}

/**
 * Job Lifecycle Hooks for Staff Chat Access Control & History Isolation
 */
export async function syncStaffChatOnJobAssignment(params: {
  jobId: string;
  customerId: string;
  newStaffId: string;
  oldStaffId?: string | null;
}): Promise<void> {
  const { jobId, customerId, newStaffId, oldStaffId } = params;
  const room = await getOrCreateCustomerRoom(customerId);
  const now = new Date();

  if (oldStaffId && oldStaffId !== newStaffId) {
    await prisma.roomMembership.updateMany({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: oldStaffId,
        jobId,
        status: RoomMembershipStatus.ACTIVE,
      },
      data: {
        status: RoomMembershipStatus.REVOKED,
        revokedAt: now,
      },
    });

    const stillActiveCount = await prisma.roomMembership.count({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: oldStaffId,
        status: RoomMembershipStatus.ACTIVE,
      },
    });
    if (stillActiveCount === 0) {
      await realtimeHub.disconnectUserFromRoom(oldStaffId, room.id);
    }
  }

  const lastMessage = await prisma.chatMessage.findFirst({
    where: { roomId: room.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

  const existingMembership = await prisma.roomMembership.findFirst({
    where: {
      roomId: room.id,
      memberType: RoomMemberType.STAFF,
      memberId: newStaffId,
      jobId,
    },
  });

  if (existingMembership) {
    // Always reset accessFromAt = now() so staff never reads prior history
    await prisma.roomMembership.update({
      where: { id: existingMembership.id },
      data: {
        status: RoomMembershipStatus.ACTIVE,
        accessFromAt: now,
        accessFromMessageId: lastMessage?.id ?? null,
        revokedAt: null,
      },
    });
  } else {
    await prisma.roomMembership.create({
      data: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: newStaffId,
        jobId,
        status: RoomMembershipStatus.ACTIVE,
        accessFromAt: now,
        accessFromMessageId: lastMessage?.id ?? null,
      },
    });
  }

  await realtimeHub.joinUserToRoom(newStaffId, room.id);
}

export async function syncStaffChatOnJobStatusChange(params: {
  jobId: string;
  customerId: string;
  assignedStaffId: string;
  newStatus: JobStatus;
  reopened?: boolean;
}): Promise<void> {
  const { jobId, customerId, assignedStaffId, newStatus, reopened } = params;
  const room = await prisma.chatRoom.findUnique({ where: { customerId } });

  if (reopened || isStaffChatAllowedForJobStatus(newStatus)) {
    if (reopened) {
      await syncStaffChatOnJobAssignment({
        jobId,
        customerId,
        newStaffId: assignedStaffId,
      });
    }
    return;
  }

  // Job is CLOSED or ABANDONED -> lock membership for this specific jobId immediately
  if (room) {
    const now = new Date();
    await prisma.roomMembership.updateMany({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        jobId,
        status: RoomMembershipStatus.ACTIVE,
      },
      data: {
        status: RoomMembershipStatus.LOCKED,
        revokedAt: now,
      },
    });

    const stillActiveCount = await prisma.roomMembership.count({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: assignedStaffId,
        status: RoomMembershipStatus.ACTIVE,
      },
    });
    if (stillActiveCount === 0) {
      await realtimeHub.disconnectUserFromRoom(assignedStaffId, room.id);
    }
  }

  await autoCompleteAssignmentsIfNoOpenOrders(customerId);
}
