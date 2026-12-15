import {
  AuthPrincipal,
  BookingCompleteness,
  BookingStatus,
  ChatContextCardSnapshot,
  ChatMessageDTO,
  ChatMessagePageDTO,
  ChatMessageType,
  ChatReadReceiptEvent,
  ChatRefType,
  ChatRoomDTO,
  ChatRoomType,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  CoordinatorInboxContactDTO,
  InboxWorkPriorityTier,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  RoomMemberType,
  RoomMembershipDTO,
  RoomMembershipStatus,
  SendChatMessageRequest,
  StaffRole,
  StaffStatus,
  isStaffChatAllowedForJobStatus,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { attachChatMediaAssetToMessage, getUploadPolicyConfig, UploadPolicyError } from './upload-policy.service';
import { createAndDispatchNotification } from './notification.service';
import {
  autoCompleteAssignmentsIfNoOpenOrders,
  enqueuePendingAssignment,
  getActiveOrPendingAssignment,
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

  const assignment = await getActiveOrPendingAssignment(room.id);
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
    roomType: ChatRoomType.CUSTOMER_SUPPORT,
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
  room: { id: string; roomType: ChatRoomType; customerId: string | null };
  effectiveAccessFromAt: Date;
  membership: RoomMembershipDTO;
}> {
  const room = await prisma.chatRoom.findUnique({
    where: { id: roomId },
    select: { id: true, roomType: true, customerId: true },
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
          customer: { select: { displayName: true, phone: true } },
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
              status: RoomMembershipStatus.ACTIVE,
            },
            select: { memberType: true, memberId: true, lastReadAt: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, createdAt: true },
          },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const directPeerIds = new Set<string>();
  for (const m of memberships) {
    if (m.room.roomType === ChatRoomType.INTERNAL_DIRECT) {
      const peer = m.room.memberships.find((pm) => pm.memberId !== actor.id);
      if (peer) directPeerIds.add(peer.memberId);
    }
  }

  const peerStaffRows =
    directPeerIds.size > 0
      ? ((await prisma.staff.findMany({
          where: { id: { in: Array.from(directPeerIds) } },
          select: { id: true, displayName: true, role: true, avatarKey: true } as Record<string, boolean>,
        })) as unknown as Array<{
          id: string;
          displayName: string;
          role: string;
          avatarKey: string | null;
        }>)
      : [];
  const peerStaffMap = new Map(peerStaffRows.map((s) => [s.id, s]));

  const seenRoomIds = new Set<string>();
  const rooms: ChatRoomDTO[] = [];

  for (const m of memberships) {
    if (seenRoomIds.has(m.roomId)) continue;
    seenRoomIds.add(m.roomId);
    const activeAssign = m.room.coordinatorAssignments[0] ?? null;
    const isDirect = m.room.roomType === ChatRoomType.INTERNAL_DIRECT;
    const peerMember = isDirect
      ? m.room.memberships.find((pm) => pm.memberId !== actor.id) ?? null
      : m.room.memberships.find((pm) => pm.memberType === RoomMemberType.CUSTOMER) ?? null;
    const peerStaff = peerMember ? peerStaffMap.get(peerMember.memberId) ?? null : null;
    const lastMsg = m.room.messages[0] ?? null;
    const unreadSince =
      m.lastReadAt && m.accessFromAt
        ? m.lastReadAt > m.accessFromAt
          ? m.lastReadAt
          : m.accessFromAt
        : (m.lastReadAt ?? m.accessFromAt ?? null);
    const unreadCount = await prisma.chatMessage.count({
      where: {
        roomId: m.roomId,
        senderId: { not: actor.id },
        ...(unreadSince ? { createdAt: { gt: unreadSince } } : {}),
      },
    });

    rooms.push({
      id: m.room.id,
      roomType: m.room.roomType as ChatRoomType,
      customerId: m.room.customerId,
      customerName: m.room.customer?.displayName,
      customerPhone: m.room.customer?.phone ?? null,
      peerStaffId: peerStaff?.id ?? null,
      peerName: isDirect ? peerStaff?.displayName ?? 'Đồng nghiệp' : m.room.customer?.displayName ?? null,
      peerRole: (peerStaff?.role as StaffRole | undefined) ?? null,
      peerAvatarKey: isDirect ? peerStaff?.avatarKey ?? null : null,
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
      peerLastReadAt: peerMember?.lastReadAt ? peerMember.lastReadAt.toISOString() : null,
      unreadCount,
      lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 120) : null,
      lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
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
          completeness: b.completeness as BookingCompleteness,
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
      if (!booking || (room.customerId !== null && booking.customerId !== room.customerId)) {
        throw new JobMutationError(
          403,
          'INVALID_CONTEXT_REF',
          'Booking được đính kèm không thuộc khách hàng của phòng chat này.'
        );
      }
    } else if (refType === ChatRefType.JOB) {
      const job = await prisma.job.findUnique({
        where: { id: refId },
        include: {
          booking: { select: { customerId: true } },
          assignments: { select: { staffId: true } },
        },
      });
      if (!job || (room.customerId !== null && job.booking.customerId !== room.customerId)) {
        throw new JobMutationError(
          403,
          'INVALID_CONTEXT_REF',
          'Job được đính kèm không thuộc khách hàng của phòng chat này.'
        );
      }
      const isStaffAssigned =
        job.assignments.length > 0
          ? job.assignments.some((a) => a.staffId === actor.id)
          : job.assignedStaffId === actor.id;
      if (actor.role === 'staff' && !isStaffAssigned) {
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
    const assignment = await enqueuePendingAssignment(roomId);
    if (assignment.status === 'PENDING_CLAIM') {
      for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
        realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId });
      }
    }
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

/**
 * Checks whether a coordinator currently holds an ACTIVE assignment
 * in the customer's support chat room.
 */
export async function getActiveChatCoordinatorForCustomer(
  customerId: string
): Promise<{ coordinatorId: string; displayName: string } | null> {
  const activeAssignment = await prisma.coordinatorAssignment.findFirst({
    where: {
      status: CoordinatorAssignmentStatus.ACTIVE,
      coordinatorId: { not: null },
      room: {
        customerId,
        roomType: ChatRoomType.CUSTOMER_SUPPORT,
      },
    },
    orderBy: [{ claimedAt: 'desc' }, { createdAt: 'desc' }],
    select: {
      coordinatorId: true,
      coordinator: { select: { displayName: true } },
    },
  });
  if (!activeAssignment?.coordinatorId) return null;
  return {
    coordinatorId: activeAssignment.coordinatorId,
    displayName: activeAssignment.coordinator?.displayName ?? 'Điều phối viên',
  };
}

export async function isCoordinatorAssignedToCustomer(
  coordinatorId: string,
  customerId: string
): Promise<boolean> {
  const activeAssignment = await prisma.coordinatorAssignment.findFirst({
    where: {
      coordinatorId,
      status: CoordinatorAssignmentStatus.ACTIVE,
      room: {
        customerId,
        roomType: ChatRoomType.CUSTOMER_SUPPORT,
      },
    },
    select: { id: true },
  });
  return Boolean(activeAssignment);
}

/**
 * Posts a CONTEXT_CARD + summary notification into the customer's support chat
 * whenever a booking document is created, updated, or confirmed.
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveCustomerChatRoomId(customerId: string, roomId?: string): Promise<string> {
  if (roomId && UUID_REGEX.test(roomId)) {
    const targetRoom = await prisma.chatRoom.findFirst({
      where: { id: roomId, customerId },
      select: { id: true },
    });
    if (targetRoom) return targetRoom.id;
  }
  const room = await getOrCreateCustomerRoom(customerId);
  return room.id;
}

/**
 * Submits a customer's booking card into their support chat room through
 * the standard `sendRoomMessage` pipeline, automatically sending a greeting
 * message first if the room has no prior messages so the room enters the
 * coordinator claim queue (`PENDING_CLAIM` + `ROOM_OFFER`).
 */
export async function submitCustomerBookingToChat(params: {
  customerId: string;
  customerPhone: string;
  customerName: string;
  bookingId: string;
  content: string;
  roomId?: string;
}): Promise<ChatMessageDTO> {
  const { customerId, customerPhone, customerName, bookingId, content, roomId } = params;
  const resolvedRoomId = await resolveCustomerChatRoomId(customerId, roomId);

  const actor: AuthPrincipal = {
    id: customerId,
    phone: customerPhone,
    role: 'customer',
    displayName: customerName,
  };

  const existingMessageCount = await prisma.chatMessage.count({
    where: { roomId: resolvedRoomId },
  });

  if (existingMessageCount === 0) {
    await sendRoomMessage(resolvedRoomId, actor, {
      messageType: ChatMessageType.TEXT,
      content: 'Yêu cầu tư vấn dịch vụ',
    });
  }

  return sendRoomMessage(resolvedRoomId, actor, {
    messageType: ChatMessageType.CONTEXT_CARD,
    refType: ChatRefType.BOOKING,
    refId: bookingId,
    content,
  });
}

export async function postBookingEventToCustomerChat(params: {
  customerId: string;
  bookingId: string;
  summaryText: string;
  roomId?: string;
  ensureQueue?: boolean;
}): Promise<ChatMessageDTO> {
  const { customerId, bookingId, summaryText, roomId, ensureQueue = false } = params;
  const resolvedRoomId = await resolveCustomerChatRoomId(customerId, roomId);

  if (ensureQueue) {
    await enqueuePendingAssignment(resolvedRoomId);
  }

  const created = await prisma.chatMessage.create({
    data: {
      roomId: resolvedRoomId,
      senderType: ChatSenderType.SYSTEM,
      senderId: null,
      messageType: ChatMessageType.CONTEXT_CARD,
      content: summaryText,
      refType: ChatRefType.BOOKING,
      refId: bookingId,
    },
  });

  const [dto] = await hydrateMessageDTOs([created]);
  realtimeHub.emitToRoom(resolvedRoomId, 'chat:message', dto);
  return dto;
}

/**
 * Posts a JOB CONTEXT_CARD into the customer's support chat room
 * when a confirmed booking is dispatched to a field staff member.
 */
export async function postJobAssignedToCustomerChat(params: {
  customerId: string;
  jobId: string;
  bookingId: string;
  staffDisplayName: string;
  staffPhone: string;
}): Promise<ChatMessageDTO> {
  const { customerId, jobId, bookingId, staffDisplayName, staffPhone } = params;
  const resolvedRoomId = await resolveCustomerChatRoomId(customerId);

  const created = await prisma.chatMessage.create({
    data: {
      roomId: resolvedRoomId,
      senderType: ChatSenderType.SYSTEM,
      senderId: null,
      messageType: ChatMessageType.CONTEXT_CARD,
      content: `Đơn #${bookingId.slice(0, 8)} đã được điều phối cho nhân viên ${staffDisplayName} (${staffPhone}).`,
      refType: ChatRefType.JOB,
      refId: jobId,
    },
  });

  const [dto] = await hydrateMessageDTOs([created]);
  realtimeHub.emitToRoom(resolvedRoomId, 'chat:message', dto);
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
  newStaffIds?: string[];
  oldStaffId?: string | null;
  oldStaffIds?: string[];
}): Promise<void> {
  const { jobId, customerId, newStaffId, newStaffIds, oldStaffId, oldStaffIds } = params;
  const room = await getOrCreateCustomerRoom(customerId);
  const now = new Date();

  const nextIds = Array.from(
    new Set(newStaffIds && newStaffIds.length > 0 ? newStaffIds : [newStaffId])
  );
  const nextSet = new Set(nextIds);
  const prevIds = Array.from(
    new Set(
      oldStaffIds && oldStaffIds.length > 0
        ? oldStaffIds
        : oldStaffId
          ? [oldStaffId]
          : []
    )
  ).filter((id) => !nextSet.has(id));

  for (const removedStaffId of prevIds) {
    await prisma.roomMembership.updateMany({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: removedStaffId,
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
        memberId: removedStaffId,
        status: RoomMembershipStatus.ACTIVE,
      },
    });
    if (stillActiveCount === 0) {
      await realtimeHub.disconnectUserFromRoom(removedStaffId, room.id);
    }
  }

  const lastMessage = await prisma.chatMessage.findFirst({
    where: { roomId: room.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

  for (const staffId of nextIds) {
    const existingMembership = await prisma.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.STAFF,
        memberId: staffId,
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
          memberId: staffId,
          jobId,
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt: now,
          accessFromMessageId: lastMessage?.id ?? null,
        },
      });
    }

    await realtimeHub.joinUserToRoom(staffId, room.id);
  }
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
  const assignmentRows = await prisma.jobAssignment.findMany({
    where: { jobId },
    select: { staffId: true },
  });
  const staffIds =
    assignmentRows.length > 0
      ? assignmentRows.map((a) => a.staffId)
      : [assignedStaffId];

  if (reopened || isStaffChatAllowedForJobStatus(newStatus)) {
    if (reopened) {
      await syncStaffChatOnJobAssignment({
        jobId,
        customerId,
        newStaffId: staffIds[0],
        newStaffIds: staffIds,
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

    for (const staffId of staffIds) {
      const stillActiveCount = await prisma.roomMembership.count({
        where: {
          roomId: room.id,
          memberType: RoomMemberType.STAFF,
          memberId: staffId,
          status: RoomMembershipStatus.ACTIVE,
        },
      });
      if (stillActiveCount === 0) {
        await realtimeHub.disconnectUserFromRoom(staffId, room.id);
      }
    }
  }

  await autoCompleteAssignmentsIfNoOpenOrders(customerId);
}

const JOB_STATUS_WORK_INFO: Record<
  JobStatus,
  { tier: InboxWorkPriorityTier; label: string }
> = {
  [JobStatus.DELIVERY_INSPECTION]: { tier: 1, label: 'Kiểm tra giao nhận' },
  [JobStatus.ABANDONED]: { tier: 1, label: 'Đơn hủy / Sự cố' },
  [JobStatus.IN_PROGRESS]: { tier: 2, label: 'Đang thực hiện' },
  [JobStatus.PICKUP_COMPLETED]: { tier: 2, label: 'Đã lấy hàng' },
  [JobStatus.IN_TRANSIT]: { tier: 2, label: 'Đang vận chuyển' },
  [JobStatus.ASSIGNED]: { tier: 3, label: 'Đã phân công' },
  [JobStatus.DISPUTED]: { tier: 1, label: 'Đang khiếu nại' },
  [JobStatus.COMPLETED]: { tier: 5, label: 'Hoàn tất công việc' },
  [JobStatus.CLIENT_CONFIRMED]: { tier: 5, label: 'Khách đã xác nhận' },
  [JobStatus.CLOSED]: { tier: 5, label: 'Đã đóng' },
};

const BOOKING_STATUS_WORK_INFO: Record<
  BookingStatus,
  { tier: InboxWorkPriorityTier; label: string }
> = {
  [BookingStatus.CREATED]: { tier: 3, label: 'Đơn mới tạo' },
  [BookingStatus.PENDING_CUSTOMER_CONFIRM]: { tier: 3, label: 'Chờ khách xác nhận' },
  [BookingStatus.CONFIRMED]: { tier: 3, label: 'Đã xác nhận đơn' },
  [BookingStatus.CONVERTED]: { tier: 3, label: 'Đã chuyển thành việc' },
  [BookingStatus.CANCELLED]: { tier: 5, label: 'Đơn đã hủy' },
};

function buildDirectKey(staffA: string, staffB: string): string {
  return [staffA, staffB].sort().join(':');
}

export async function getOrCreateDirectRoom(
  actor: AuthPrincipal,
  targetStaffId: string
): Promise<ChatRoomDTO> {
  if (actor.role !== 'coordinator' && actor.role !== 'staff') {
    throw new JobMutationError(
      403,
      'FORBIDDEN',
      'Chỉ nhân sự nội bộ mới được khởi tạo cuộc trò chuyện trực tiếp.'
    );
  }

  const actorMemberType =
    actor.role === 'coordinator' ? RoomMemberType.COORDINATOR : RoomMemberType.STAFF;

  if (actor.id === targetStaffId) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Không thể tự tạo phòng chat với chính mình.'
    );
  }

  const targetStaff = await prisma.staff.findUnique({
    where: { id: targetStaffId },
    select: { id: true, displayName: true, role: true, status: true },
  });

  if (!targetStaff || targetStaff.status !== StaffStatus.ACTIVE) {
    throw new JobMutationError(
      404,
      'NOT_FOUND',
      'Nhân sự không tồn tại hoặc đang ngừng hoạt động.'
    );
  }

  const directKey = buildDirectKey(actor.id, targetStaff.id);
  const now = new Date();

  const room = await prisma.$transaction(async (tx) => {
    let existingRoom = await tx.chatRoom.findUnique({
      where: { directKey },
    });

    if (!existingRoom) {
      existingRoom = await tx.chatRoom.create({
        data: {
          roomType: ChatRoomType.INTERNAL_DIRECT,
          customerId: null,
          directKey,
        },
      });
    }

    const participants: Array<{ id: string; memberType: RoomMemberType }> = [
      { id: actor.id, memberType: actorMemberType },
      {
        id: targetStaff.id,
        memberType:
          targetStaff.role === StaffRole.COORDINATOR
            ? RoomMemberType.COORDINATOR
            : RoomMemberType.STAFF,
      },
    ];

    for (const p of participants) {
      const m = await tx.roomMembership.findFirst({
        where: {
          roomId: existingRoom.id,
          memberType: p.memberType,
          memberId: p.id,
        },
      });
      if (!m) {
        await tx.roomMembership.create({
          data: {
            roomId: existingRoom.id,
            memberType: p.memberType,
            memberId: p.id,
            status: RoomMembershipStatus.ACTIVE,
            accessFromAt: existingRoom.createdAt,
          },
        });
      } else if (m.status !== RoomMembershipStatus.ACTIVE) {
        await tx.roomMembership.update({
          where: { id: m.id },
          data: { status: RoomMembershipStatus.ACTIVE, revokedAt: null },
        });
      }
    }

    return existingRoom;
  });

  await Promise.all([
    realtimeHub.joinUserToRoom(actor.id, room.id),
    realtimeHub.joinUserToRoom(targetStaff.id, room.id),
  ]);

  const [myMembership, peerMembership, lastMessage] = await Promise.all([
    prisma.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: actorMemberType,
        memberId: actor.id,
        status: RoomMembershipStatus.ACTIVE,
      },
    }),
    prisma.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberId: targetStaff.id,
        status: RoomMembershipStatus.ACTIVE,
      },
      select: { lastReadAt: true },
    }),
    prisma.chatMessage.findFirst({
      where: { roomId: room.id },
      orderBy: { createdAt: 'desc' },
      select: { content: true, createdAt: true },
    }),
  ]);

  const unreadCount = await prisma.chatMessage.count({
    where: {
      roomId: room.id,
      senderId: { not: actor.id },
      ...(myMembership?.lastReadAt ? { createdAt: { gt: myMembership.lastReadAt } } : {}),
    },
  });

  return {
    id: room.id,
    roomType: ChatRoomType.INTERNAL_DIRECT,
    customerId: null,
    peerStaffId: targetStaff.id,
    peerName: targetStaff.displayName,
    peerRole: targetStaff.role as StaffRole,
    peerAvatarKey: (targetStaff as { avatarKey?: string | null }).avatarKey ?? null,
    status: room.status as ChatRoomDTO['status'],
    createdAt: room.createdAt.toISOString(),
    updatedAt: (lastMessage?.createdAt ?? now).toISOString(),
    activeAssignment: null,
    myMembership: myMembership ? mapMembershipToDTO(myMembership) : null,
    peerLastReadAt: peerMembership?.lastReadAt ? peerMembership.lastReadAt.toISOString() : null,
    unreadCount,
    lastMessagePreview: lastMessage ? lastMessage.content.slice(0, 120) : null,
    lastMessageAt: lastMessage ? lastMessage.createdAt.toISOString() : null,
  };
}

export async function listCoordinatorInboxContacts(
  coordinatorId: string
): Promise<CoordinatorInboxContactDTO[]> {
  // 1. Customer support rooms: PENDING_CLAIM (any) + ACTIVE (assigned to this coordinator)
  const customerRooms = await prisma.chatRoom.findMany({
    where: {
      roomType: ChatRoomType.CUSTOMER_SUPPORT,
      customerId: { not: null },
      coordinatorAssignments: {
        some: {
          OR: [
            { status: CoordinatorAssignmentStatus.PENDING_CLAIM },
            { status: CoordinatorAssignmentStatus.ACTIVE, coordinatorId },
          ],
        },
      },
    },
    include: {
      customer: { select: { id: true, displayName: true, phone: true } },
      coordinatorAssignments: {
        where: {
          status: {
            in: [CoordinatorAssignmentStatus.PENDING_CLAIM, CoordinatorAssignmentStatus.ACTIVE],
          },
        },
        include: { coordinator: { select: { displayName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      memberships: {
        where: { status: RoomMembershipStatus.ACTIVE },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { content: true, createdAt: true },
      },
    },
  });

  const customerIds = customerRooms
    .map((r) => r.customerId)
    .filter((id): id is string => Boolean(id));

  const latestBookings =
    customerIds.length > 0
      ? await prisma.booking.findMany({
          where: { customerId: { in: customerIds } },
          include: {
            job: {
              select: { id: true, status: true },
            },
          },
          orderBy: { updatedAt: 'desc' },
        })
      : [];

  const latestBookingByCustomer = new Map<string, (typeof latestBookings)[number]>();
  for (const b of latestBookings) {
    if (!latestBookingByCustomer.has(b.customerId)) {
      latestBookingByCustomer.set(b.customerId, b);
    }
  }

  const contacts: CoordinatorInboxContactDTO[] = [];

  for (const room of customerRooms) {
    if (!room.customer) continue;
    const activeAssign = room.coordinatorAssignments[0] ?? null;
    if (!activeAssign) continue;
    if (
      activeAssign.status === CoordinatorAssignmentStatus.ACTIVE &&
      activeAssign.coordinatorId !== coordinatorId
    ) {
      continue;
    }

    const myMembership = room.memberships.find(
      (m) => m.memberType === RoomMemberType.COORDINATOR && m.memberId === coordinatorId
    );
    const customerMembership = room.memberships.find(
      (m) => m.memberType === RoomMemberType.CUSTOMER
    );
    const lastMsg = room.messages[0] ?? null;
    const unreadCount = await prisma.chatMessage.count({
      where: {
        roomId: room.id,
        senderType: { not: ChatSenderType.COORDINATOR },
        ...(myMembership?.lastReadAt ? { createdAt: { gt: myMembership.lastReadAt } } : {}),
      },
    });

    const booking = latestBookingByCustomer.get(room.customer.id) ?? null;
    const job = booking?.job ?? null;

    let workPriorityTier: InboxWorkPriorityTier = 3;
    let workStatusLabel = 'Hỗ trợ khách hàng';

    if (activeAssign.status === CoordinatorAssignmentStatus.PENDING_CLAIM) {
      workPriorityTier = 1;
      workStatusLabel = 'Chờ tiếp nhận';
    } else if (job) {
      const info = JOB_STATUS_WORK_INFO[job.status as JobStatus];
      workPriorityTier = info.tier;
      workStatusLabel = info.label;
    } else if (booking) {
      const info = BOOKING_STATUS_WORK_INFO[booking.status as BookingStatus];
      workPriorityTier = info.tier;
      workStatusLabel = info.label;
    }

    const roomDTO: ChatRoomDTO = {
      id: room.id,
      roomType: ChatRoomType.CUSTOMER_SUPPORT,
      customerId: room.customer.id,
      customerName: room.customer.displayName,
      peerName: room.customer.displayName,
      status: room.status as ChatRoomDTO['status'],
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
      activeAssignment: {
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
      },
      myMembership: myMembership ? mapMembershipToDTO(myMembership) : null,
      peerLastReadAt: customerMembership?.lastReadAt
        ? customerMembership.lastReadAt.toISOString()
        : null,
      unreadCount,
      lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 120) : null,
      lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
    };

    contacts.push({
      contactKey: `customer:${room.customer.id}`,
      roomId: room.id,
      roomType: ChatRoomType.CUSTOMER_SUPPORT,
      actorType: 'CUSTOMER',
      actorId: room.customer.id,
      displayName: room.customer.displayName,
      phone: room.customer.phone,
      isOnline: realtimeHub.isUserOnline(room.customer.id),
      assignmentStatus: activeAssign.status as CoordinatorAssignmentStatus,
      activeJobId: job?.id ?? null,
      activeJobStatus: (job?.status as JobStatus | undefined) ?? null,
      activeBookingId: booking?.id ?? null,
      activeBookingStatus: (booking?.status as BookingStatus | undefined) ?? null,
      activeRoomCount: null,
      workStatusLabel,
      workPriorityTier,
      lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 120) : null,
      lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : room.createdAt.toISOString(),
      unreadCount,
      room: roomDTO,
    });
  }

  // 2. Internal colleagues (STAFF & COORDINATORs)
  const internalContacts = await listInternalInboxContacts(coordinatorId);
  contacts.push(...internalContacts);

  return contacts;
}

export async function listInternalInboxContacts(
  actorId: string
): Promise<CoordinatorInboxContactDTO[]> {
  const contacts: CoordinatorInboxContactDTO[] = [];

  const colleagues = (await prisma.staff.findMany({
    where: {
      status: StaffStatus.ACTIVE,
      id: { not: actorId },
    },
    select: {
      id: true,
      displayName: true,
      phone: true,
      role: true,
      avatarKey: true,
    } as Record<string, boolean>,
    orderBy: { displayName: 'asc' },
  })) as unknown as Array<{
    id: string;
    displayName: string;
    phone: string;
    role: string;
    avatarKey: string | null;
  }>;

  const staffIds = colleagues.filter((c) => c.role === StaffRole.STAFF).map((c) => c.id);
  const coordinatorIds = colleagues
    .filter((c) => c.role === StaffRole.COORDINATOR)
    .map((c) => c.id);

  const [activeStaffJobs, coordinatorLoadRows, directRooms] = await Promise.all([
    staffIds.length > 0
      ? prisma.jobAssignment
          .findMany({
            where: {
              staffId: { in: staffIds },
              job: {
                status: {
                  in: [
                    JobStatus.ASSIGNED,
                    JobStatus.IN_PROGRESS,
                    JobStatus.PICKUP_COMPLETED,
                    JobStatus.IN_TRANSIT,
                    JobStatus.DELIVERY_INSPECTION,
                  ],
                },
              },
            },
            select: {
              staffId: true,
              job: { select: { id: true, status: true, bookingId: true } },
            },
          })
          .then((rows) =>
            rows.map((r) => ({
              id: r.job.id,
              assignedStaffId: r.staffId,
              status: r.job.status,
              bookingId: r.job.bookingId,
            }))
          )
      : Promise.resolve([]),
    coordinatorIds.length > 0
      ? prisma.coordinatorAssignment.groupBy({
          by: ['coordinatorId'],
          where: {
            status: CoordinatorAssignmentStatus.ACTIVE,
            coordinatorId: { in: coordinatorIds },
          },
          _count: { id: true },
        })
      : Promise.resolve([]),
    colleagues.length > 0
      ? prisma.chatRoom.findMany({
          where: {
            roomType: ChatRoomType.INTERNAL_DIRECT,
            directKey: {
              in: colleagues.map((c) => buildDirectKey(actorId, c.id)),
            },
          },
          include: {
            memberships: {
              where: { status: RoomMembershipStatus.ACTIVE },
            },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { content: true, createdAt: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const directRoomByKey = new Map(
    directRooms.filter((r) => r.directKey).map((r) => [r.directKey!, r])
  );
  const coordinatorLoadMap = new Map<string, number>();
  for (const row of coordinatorLoadRows) {
    if (row.coordinatorId) {
      coordinatorLoadMap.set(row.coordinatorId, row._count.id);
    }
  }

  const jobsByStaff = new Map<string, typeof activeStaffJobs>();
  for (const j of activeStaffJobs) {
    if (!j.assignedStaffId) continue;
    const list = jobsByStaff.get(j.assignedStaffId) ?? [];
    list.push(j);
    jobsByStaff.set(j.assignedStaffId, list);
  }

  for (const colleague of colleagues) {
    const dKey = buildDirectKey(actorId, colleague.id);
    const directRoom = directRoomByKey.get(dKey) ?? null;
    const isCoord = colleague.role === StaffRole.COORDINATOR;
    const isOnline = realtimeHub.isUserOnline(colleague.id);

    let workPriorityTier: InboxWorkPriorityTier = 4;
    let workStatusLabel = isCoord
      ? isOnline
        ? 'Điều phối trực tuyến'
        : 'Điều phối ngoại tuyến'
      : isOnline
        ? 'Nhân viên đang rảnh'
        : 'Nhân viên ngoại tuyến';
    let activeJobId: string | null = null;
    let activeJobStatus: JobStatus | null = null;
    let activeBookingId: string | null = null;
    const activeRoomCount = isCoord ? coordinatorLoadMap.get(colleague.id) ?? 0 : null;

    if (!isCoord) {
      const staffJobs = jobsByStaff.get(colleague.id) ?? [];
      if (staffJobs.length > 0) {
        let bestTier: InboxWorkPriorityTier = 5;
        let bestJob = staffJobs[0];
        for (const sj of staffJobs) {
          const info = JOB_STATUS_WORK_INFO[sj.status as JobStatus];
          if (info.tier < bestTier) {
            bestTier = info.tier;
            bestJob = sj;
          }
        }
        const bestInfo = JOB_STATUS_WORK_INFO[bestJob.status as JobStatus];
        workPriorityTier = bestInfo.tier;
        workStatusLabel = bestInfo.label;
        activeJobId = bestJob.id;
        activeJobStatus = bestJob.status as JobStatus;
        activeBookingId = bestJob.bookingId;
      }
    }

    let unreadCount = 0;
    let lastMessagePreview: string | null = null;
    let lastMessageAt: string | null = null;
    let roomDTO: ChatRoomDTO | null = null;

    if (directRoom) {
      const myMembership = directRoom.memberships.find((m) => m.memberId === actorId);
      const peerMembership = directRoom.memberships.find((m) => m.memberId === colleague.id);
      const lastMsg = directRoom.messages[0] ?? null;

      unreadCount = await prisma.chatMessage.count({
        where: {
          roomId: directRoom.id,
          senderId: { not: actorId },
          ...(myMembership?.lastReadAt ? { createdAt: { gt: myMembership.lastReadAt } } : {}),
        },
      });
      lastMessagePreview = lastMsg ? lastMsg.content.slice(0, 120) : null;
      lastMessageAt = lastMsg ? lastMsg.createdAt.toISOString() : null;

      roomDTO = {
        id: directRoom.id,
        roomType: ChatRoomType.INTERNAL_DIRECT,
        customerId: null,
        peerStaffId: colleague.id,
        peerName: colleague.displayName,
        peerRole: colleague.role as StaffRole,
        peerAvatarKey: colleague.avatarKey ?? null,
        status: directRoom.status as ChatRoomDTO['status'],
        createdAt: directRoom.createdAt.toISOString(),
        updatedAt: directRoom.updatedAt.toISOString(),
        activeAssignment: null,
        myMembership: myMembership ? mapMembershipToDTO(myMembership) : null,
        peerLastReadAt: peerMembership?.lastReadAt
          ? peerMembership.lastReadAt.toISOString()
          : null,
        unreadCount,
        lastMessagePreview,
        lastMessageAt,
      };
    }

    contacts.push({
      contactKey: `staff:${colleague.id}`,
      roomId: directRoom?.id ?? null,
      roomType: ChatRoomType.INTERNAL_DIRECT,
      actorType: isCoord ? 'COORDINATOR' : 'STAFF',
      actorId: colleague.id,
      displayName: colleague.displayName,
      phone: colleague.phone,
      avatarKey: colleague.avatarKey ?? null,
      isOnline,
      assignmentStatus: null,
      activeJobId,
      activeJobStatus,
      activeBookingId,
      activeBookingStatus: null,
      activeRoomCount,
      workStatusLabel,
      workPriorityTier,
      lastMessagePreview,
      lastMessageAt,
      unreadCount,
      room: roomDTO,
    });
  }

  return contacts;
}
