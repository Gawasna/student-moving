import {
  BookingStatus,
  ChatAssignmentUpdatedEvent,
  ChatRoomStatus,
  ChatRoomType,
  CoordinatorAssignmentDTO,
  CoordinatorAssignmentStatus,
  CoordinatorQueueItemDTO,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  RoomMemberType,
  RoomMembershipStatus,
  StaffRole,
  StaffStatus,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { createAndDispatchNotification } from './notification.service';
import { JobMutationError } from './job-mutation.service';

export const PENDING_CLAIM_AUTO_ASSIGN_DELAY_MS = 5 * 60 * 1000;

interface PendingTimerEntry {
  timer: ReturnType<typeof setTimeout>;
  excludeCoordinatorIds: string[];
}

const pendingTimers = new Map<string, PendingTimerEntry>();
const noCoordinatorOnlineRooms = new Set<string>();
let pendingTimeoutMs = PENDING_CLAIM_AUTO_ASSIGN_DELAY_MS;

export function setPendingClaimTimeoutMsForTest(ms: number): void {
  pendingTimeoutMs = ms;
}

export function clearPendingQueueTimers(): void {
  for (const entry of pendingTimers.values()) {
    clearTimeout(entry.timer);
  }
  pendingTimers.clear();
  noCoordinatorOnlineRooms.clear();
}

function cancelPendingTimer(roomId: string): void {
  const entry = pendingTimers.get(roomId);
  if (entry) {
    clearTimeout(entry.timer);
    pendingTimers.delete(roomId);
  }
}

function schedulePendingAutoAssign(
  roomId: string,
  excludeCoordinatorIds: string[] = [],
  delayMs = pendingTimeoutMs
): void {
  cancelPendingTimer(roomId);
  const timer = setTimeout(() => {
    pendingTimers.delete(roomId);
    void tryAutoAssignPendingRoom(roomId, excludeCoordinatorIds).catch((err) => {
      console.error('[coordinator-queue] auto-assign timer error:', err);
    });
  }, Math.max(0, delayMs));
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  pendingTimers.set(roomId, { timer, excludeCoordinatorIds });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapAssignmentToDTO(a: any): CoordinatorAssignmentDTO {
  return {
    id: a.id,
    roomId: a.roomId,
    coordinatorId: a.coordinatorId ?? null,
    coordinatorName: a.coordinator?.displayName ?? null,
    status: a.status,
    priorityScore: a.priorityScore,
    claimedAt: a.claimedAt ? a.claimedAt.toISOString() : null,
    releasedAt: a.releasedAt ? a.releasedAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function getRankedCoordinatorsForOffer(): Promise<
  Array<{ id: string; score: number; online: boolean; activeCount: number }>
> {
  const coordinators = await prisma.staff.findMany({
    where: { role: StaffRole.COORDINATOR, status: StaffStatus.ACTIVE },
    select: { id: true },
  });

  if (coordinators.length === 0) return [];

  const activeCounts = await prisma.coordinatorAssignment.groupBy({
    by: ['coordinatorId'],
    where: {
      status: CoordinatorAssignmentStatus.ACTIVE,
      coordinatorId: { not: null },
    },
    _count: { id: true },
  });

  const countMap = new Map<string, number>();
  for (const row of activeCounts) {
    if (row.coordinatorId) {
      countMap.set(row.coordinatorId, row._count.id);
    }
  }

  return coordinators
    .map((c) => {
      const online = realtimeHub.isCoordinatorOnline(c.id);
      const activeCount = countMap.get(c.id) ?? 0;
      const score = (online ? 1000 : 0) - activeCount * 10;
      return { id: c.id, score, online, activeCount };
    })
    .sort((a, b) => b.score - a.score);
}

async function emitAssignmentUpdated(
  roomId: string,
  activeAssignment: CoordinatorAssignmentDTO | null,
  knownCustomerId?: string | null,
  waitingReason: 'NO_COORDINATOR_ONLINE' | null = null
): Promise<void> {
  const payload: ChatAssignmentUpdatedEvent = {
    roomId,
    activeAssignment,
    waitingReason,
  };
  realtimeHub.emitToRoom(roomId, 'chat:assignment_updated', payload);

  let customerId = knownCustomerId;
  if (customerId === undefined) {
    const room = await prisma.chatRoom.findUnique({
      where: { id: roomId },
      select: { customerId: true },
    });
    customerId = room?.customerId ?? null;
  }

  if (customerId) {
    realtimeHub.emitToUser(customerId, 'chat:assignment_updated', payload);
  }
}

function activeOrPendingAssignmentWhere(roomId: string) {
  return {
    roomId,
    OR: [
      { status: CoordinatorAssignmentStatus.PENDING_CLAIM },
      { status: CoordinatorAssignmentStatus.ACTIVE, coordinatorId: { not: null } },
    ],
  };
}

export async function getActiveOrPendingAssignment(
  roomId: string
): Promise<CoordinatorAssignmentDTO | null> {
  const existing = await prisma.coordinatorAssignment.findFirst({
    where: activeOrPendingAssignmentWhere(roomId),
    include: { coordinator: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return existing ? mapAssignmentToDTO(existing) : null;
}

export async function enqueuePendingAssignment(
  roomId: string,
  options?: { excludeCoordinatorIds?: string[] }
): Promise<CoordinatorAssignmentDTO> {
  const existing = await prisma.coordinatorAssignment.findFirst({
    where: activeOrPendingAssignmentWhere(roomId),
    include: { coordinator: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    // Do NOT reset the 5-minute clock when customer sends follow-up messages
    if (
      existing.status === CoordinatorAssignmentStatus.PENDING_CLAIM &&
      !pendingTimers.has(roomId) &&
      !noCoordinatorOnlineRooms.has(roomId)
    ) {
      const elapsed = Date.now() - existing.updatedAt.getTime();
      const remaining = Math.max(0, pendingTimeoutMs - elapsed);
      schedulePendingAutoAssign(roomId, options?.excludeCoordinatorIds ?? [], remaining);
    }
    return mapAssignmentToDTO(existing);
  }

  noCoordinatorOnlineRooms.delete(roomId);
  const ranked = await getRankedCoordinatorsForOffer();
  const topScore = ranked[0]?.score ?? 0;

  const created = await prisma.coordinatorAssignment.create({
    data: {
      roomId,
      status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      priorityScore: topScore,
    },
    include: { coordinator: { select: { displayName: true } } },
  });

  const room = await prisma.chatRoom.findUnique({
    where: { id: roomId },
    include: { customer: { select: { displayName: true } } },
  });

  const preferredBooking = room?.customerId
    ? await prisma.booking.findFirst({
        where: {
          customerId: room.customerId,
          assignedCoordinatorId: { not: null },
          status: {
            in: [
              BookingStatus.CREATED,
              BookingStatus.PENDING_CUSTOMER_CONFIRM,
              BookingStatus.CONFIRMED,
            ],
          },
        },
        orderBy: { updatedAt: 'desc' },
        select: { assignedCoordinatorId: true },
      })
    : null;

  const customerName = room?.customer?.displayName ?? 'Khách hàng';
  const targetCoordinators = ranked.filter((c) => c.online);
  const baseNotify = targetCoordinators.length > 0 ? targetCoordinators : ranked;
  const preferredCoordId = preferredBooking?.assignedCoordinatorId;
  const sortedNotify = preferredCoordId
    ? [
        ...baseNotify.filter((c) => c.id === preferredCoordId),
        ...baseNotify.filter((c) => c.id !== preferredCoordId),
      ]
    : baseNotify;
  const notifyList = sortedNotify.slice(0, 3);

  for (const coord of notifyList) {
    realtimeHub.emitToUser(coord.id, 'coordinator:queue_updated', { roomId });
    await createAndDispatchNotification({
      recipientType: NotificationRecipientType.STAFF,
      recipientId: coord.id,
      type: NotificationType.ROOM_OFFER,
      title: 'Phòng chat mới chờ tiếp nhận',
      body: `${customerName} đang cần tư vấn/hỗ trợ.`,
      data: { roomId, assignmentId: created.id },
      skipPushIfOnline: true,
    });
  }

  const dto = mapAssignmentToDTO(created);
  await emitAssignmentUpdated(roomId, dto, room?.customerId, null);
  schedulePendingAutoAssign(roomId, options?.excludeCoordinatorIds ?? []);
  return dto;
}

export async function ensurePendingAssignment(roomId: string): Promise<CoordinatorAssignmentDTO> {
  return enqueuePendingAssignment(roomId);
}

export async function tryAutoAssignPendingRoom(
  roomId: string,
  excludeCoordinatorIds: string[] = []
): Promise<CoordinatorAssignmentDTO | null> {
  const pending = await prisma.coordinatorAssignment.findFirst({
    where: {
      roomId,
      status: CoordinatorAssignmentStatus.PENDING_CLAIM,
    },
    include: { coordinator: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (!pending) {
    noCoordinatorOnlineRooms.delete(roomId);
    return null;
  }

  const excludeSet = new Set(excludeCoordinatorIds);
  const ranked = await getRankedCoordinatorsForOffer();
  const onlineCoordinators = ranked.filter((c) => c.online);
  const eligibleOnline = onlineCoordinators.filter((c) => !excludeSet.has(c.id));

  if (eligibleOnline.length === 0) {
    if (onlineCoordinators.length === 0) {
      noCoordinatorOnlineRooms.add(roomId);
      const pendingDto = mapAssignmentToDTO(pending);
      await emitAssignmentUpdated(roomId, pendingDto, undefined, 'NO_COORDINATOR_ONLINE');
      return pendingDto;
    }
    return mapAssignmentToDTO(pending);
  }

  noCoordinatorOnlineRooms.delete(roomId);
  return ensureOrAutoAssignCoordinator(roomId, { excludeCoordinatorIds });
}

/**
 * Auto-assigns the room immediately to the least-loaded online coordinator when
 * a customer sends a message and no coordinator is currently ACTIVE.
 * Falls back to PENDING_CLAIM when no coordinator is online.
 */
export async function ensureOrAutoAssignCoordinator(
  roomId: string,
  options?: { excludeCoordinatorIds?: string[] }
): Promise<CoordinatorAssignmentDTO> {
  const existingActive = await prisma.coordinatorAssignment.findFirst({
    where: {
      roomId,
      status: CoordinatorAssignmentStatus.ACTIVE,
      coordinatorId: { not: null },
    },
    include: { coordinator: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (existingActive) {
    return mapAssignmentToDTO(existingActive);
  }

  const excludeSet = new Set(options?.excludeCoordinatorIds ?? []);
  const ranked = await getRankedCoordinatorsForOffer();
  const onlineCoordinators = ranked.filter((c) => c.online && !excludeSet.has(c.id));

  if (onlineCoordinators.length === 0) {
    return ensurePendingAssignment(roomId);
  }

  const targetCoordinator = onlineCoordinators[0];
  const now = new Date();

  const assigned = await prisma.$transaction(async (tx) => {
    const activeCheck = await tx.coordinatorAssignment.findFirst({
      where: {
        roomId,
        status: CoordinatorAssignmentStatus.ACTIVE,
        coordinatorId: { not: null },
      },
      include: { coordinator: { select: { displayName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    if (activeCheck) {
      return { assignment: activeCheck, newlyAssigned: false };
    }

    const pendingRow = await tx.coordinatorAssignment.findFirst({
      where: {
        roomId,
        status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true },
    });

    const accessFromAt = pendingRow?.createdAt ?? now;

    const updatedPending = pendingRow
      ? await tx.coordinatorAssignment.updateMany({
          where: {
            id: pendingRow.id,
            status: CoordinatorAssignmentStatus.PENDING_CLAIM,
          },
          data: {
            coordinatorId: targetCoordinator.id,
            status: CoordinatorAssignmentStatus.ACTIVE,
            claimedAt: now,
            priorityScore: targetCoordinator.score,
          },
        })
      : { count: 0 };

    if (updatedPending.count === 0) {
      await tx.coordinatorAssignment.create({
        data: {
          roomId,
          coordinatorId: targetCoordinator.id,
          status: CoordinatorAssignmentStatus.ACTIVE,
          claimedAt: now,
          priorityScore: targetCoordinator.score,
        },
      });
    }

    const existingMembership = await tx.roomMembership.findFirst({
      where: {
        roomId,
        memberType: RoomMemberType.COORDINATOR,
        memberId: targetCoordinator.id,
      },
    });

    if (existingMembership) {
      await tx.roomMembership.update({
        where: { id: existingMembership.id },
        data: {
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt,
          revokedAt: null,
        },
      });
    } else {
      await tx.roomMembership.create({
        data: {
          roomId,
          memberType: RoomMemberType.COORDINATOR,
          memberId: targetCoordinator.id,
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt,
        },
      });
    }

    const activeRow = await tx.coordinatorAssignment.findFirstOrThrow({
      where: {
        roomId,
        coordinatorId: targetCoordinator.id,
        status: CoordinatorAssignmentStatus.ACTIVE,
      },
      include: { coordinator: { select: { displayName: true } } },
      orderBy: { claimedAt: 'desc' },
    });

    return { assignment: activeRow, newlyAssigned: true };
  });

  const dto = mapAssignmentToDTO(assigned.assignment);

  if (assigned.newlyAssigned && assigned.assignment.coordinatorId) {
    cancelPendingTimer(roomId);
    noCoordinatorOnlineRooms.delete(roomId);
    const assignedId = assigned.assignment.coordinatorId;
    await realtimeHub.joinUserToRoom(assignedId, roomId);
    for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
      realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId });
    }
    const room = await prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: { customer: { select: { displayName: true } } },
    });
    const customerName = room?.customer?.displayName ?? 'Khách hàng';
    await createAndDispatchNotification({
      recipientType: NotificationRecipientType.STAFF,
      recipientId: assignedId,
      type: NotificationType.ROOM_OFFER,
      title: 'Hệ thống đã gán phòng hỗ trợ mới',
      body: `Bạn vừa được tự động phân công hỗ trợ ${customerName}.`,
      data: { roomId, assignmentId: assigned.assignment.id },
      skipPushIfOnline: true,
    });
    await emitAssignmentUpdated(roomId, dto, room?.customerId);
  }

  return dto;
}

export async function listPendingQueue(): Promise<CoordinatorQueueItemDTO[]> {
  const pending = await prisma.coordinatorAssignment.findMany({
    where: {
      status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      room: { roomType: 'CUSTOMER_SUPPORT' },
    },
    include: {
      room: {
        include: {
          customer: { select: { id: true, displayName: true } },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, createdAt: true },
          },
        },
      },
    },
    orderBy: [{ priorityScore: 'desc' }, { createdAt: 'asc' }],
  });

  return pending
    .filter((item) => item.room.customer !== null)
    .map((item) => {
      const lastMsg = item.room.messages[0] ?? null;
      return {
        assignmentId: item.id,
        roomId: item.roomId,
        customerId: item.room.customer!.id,
        customerName: item.room.customer!.displayName,
        priorityScore: item.priorityScore,
        lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 120) : null,
        lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
      };
    });
}

export async function claimRoom(
  roomId: string,
  coordinatorId: string
): Promise<CoordinatorAssignmentDTO> {
  const now = new Date();

  const updatedAssignment = await prisma.$transaction(async (tx) => {
    const pendingRow = await tx.coordinatorAssignment.findFirst({
      where: {
        roomId,
        status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true },
    });

    if (!pendingRow) {
      throw new JobMutationError(
        409,
        'ROOM_ALREADY_CLAIMED',
        'Phòng chat đã được điều phối viên khác nhận hoặc không còn trong hàng đợi.',
        true
      );
    }

    const claimResult = await tx.coordinatorAssignment.updateMany({
      where: {
        id: pendingRow.id,
        status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      },
      data: {
        coordinatorId,
        status: CoordinatorAssignmentStatus.ACTIVE,
        claimedAt: now,
      },
    });

    if (claimResult.count === 0) {
      throw new JobMutationError(
        409,
        'ROOM_ALREADY_CLAIMED',
        'Phòng chat đã được điều phối viên khác nhận hoặc không còn trong hàng đợi.',
        true
      );
    }

    const accessFromAt = pendingRow.createdAt;

    const existingMembership = await tx.roomMembership.findFirst({
      where: {
        roomId,
        memberType: RoomMemberType.COORDINATOR,
        memberId: coordinatorId,
      },
    });

    if (existingMembership) {
      await tx.roomMembership.update({
        where: { id: existingMembership.id },
        data: {
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt,
          revokedAt: null,
        },
      });
    } else {
      await tx.roomMembership.create({
        data: {
          roomId,
          memberType: RoomMemberType.COORDINATOR,
          memberId: coordinatorId,
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt,
        },
      });
    }

    return tx.coordinatorAssignment.findFirstOrThrow({
      where: {
        roomId,
        coordinatorId,
        status: CoordinatorAssignmentStatus.ACTIVE,
      },
      include: {
        coordinator: { select: { displayName: true } },
        room: { select: { customerId: true } },
      },
      orderBy: { claimedAt: 'desc' },
    });
  });

  if (updatedAssignment.room?.customerId) {
    await prisma.booking.updateMany({
      where: {
        customerId: updatedAssignment.room.customerId,
        assignedCoordinatorId: null,
        status: {
          in: [
            BookingStatus.CREATED,
            BookingStatus.PENDING_CUSTOMER_CONFIRM,
            BookingStatus.CONFIRMED,
          ],
        },
      },
      data: { assignedCoordinatorId: coordinatorId },
    });
  }

  cancelPendingTimer(roomId);
  noCoordinatorOnlineRooms.delete(roomId);

  const dto = mapAssignmentToDTO(updatedAssignment);
  await realtimeHub.joinUserToRoom(coordinatorId, roomId);
  for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
    realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId });
  }
  await emitAssignmentUpdated(roomId, dto, undefined, null);

  return dto;
}

/**
 * Ensures a customer's CUSTOMER_SUPPORT chat room exists and is claimed (ACTIVE)
 * by the given coordinator when they claim or confirm the customer's booking.
 */
export async function ensureCoordinatorClaimedCustomerRoom(
  customerId: string,
  coordinatorId: string
): Promise<CoordinatorAssignmentDTO | null> {
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    let room = await tx.chatRoom.findUnique({
      where: { customerId },
      select: { id: true },
    });
    if (!room) {
      room = await tx.chatRoom.create({
        data: {
          roomType: ChatRoomType.CUSTOMER_SUPPORT,
          customerId,
          status: ChatRoomStatus.OPEN,
        },
        select: { id: true },
      });
    }

    const activeOther = await tx.coordinatorAssignment.findFirst({
      where: {
        roomId: room.id,
        status: CoordinatorAssignmentStatus.ACTIVE,
      },
      include: {
        coordinator: { select: { displayName: true } },
        room: { select: { customerId: true } },
      },
      orderBy: [{ claimedAt: 'desc' }, { createdAt: 'desc' }],
    });

    if (activeOther && activeOther.coordinatorId && activeOther.coordinatorId !== coordinatorId) {
      return { roomId: room.id, assignment: null as null, alreadyOwnedByOther: true };
    }

    let assignment = activeOther;
    const pendingRow = !assignment
      ? await tx.coordinatorAssignment.findFirst({
          where: {
            roomId: room.id,
            status: CoordinatorAssignmentStatus.PENDING_CLAIM,
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true, createdAt: true },
        })
      : null;

    if (!assignment && pendingRow) {
      await tx.coordinatorAssignment.updateMany({
        where: {
          id: pendingRow.id,
          status: CoordinatorAssignmentStatus.PENDING_CLAIM,
        },
        data: {
          coordinatorId,
          status: CoordinatorAssignmentStatus.ACTIVE,
          claimedAt: now,
        },
      });
      assignment = await tx.coordinatorAssignment.findFirst({
        where: { id: pendingRow.id, status: CoordinatorAssignmentStatus.ACTIVE },
        include: {
          coordinator: { select: { displayName: true } },
          room: { select: { customerId: true } },
        },
      });
    }

    if (!assignment) {
      assignment = await tx.coordinatorAssignment.create({
        data: {
          roomId: room.id,
          coordinatorId,
          status: CoordinatorAssignmentStatus.ACTIVE,
          claimedAt: now,
        },
        include: {
          coordinator: { select: { displayName: true } },
          room: { select: { customerId: true } },
        },
      });
    }

    const existingCustomerMembership = await tx.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.CUSTOMER,
        memberId: customerId,
      },
    });
    if (!existingCustomerMembership) {
      await tx.roomMembership.create({
        data: {
          roomId: room.id,
          memberType: RoomMemberType.CUSTOMER,
          memberId: customerId,
          status: RoomMembershipStatus.ACTIVE,
        },
      });
    }

    const accessFromAt = pendingRow?.createdAt ?? assignment.createdAt;
    const existingMembership = await tx.roomMembership.findFirst({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.COORDINATOR,
        memberId: coordinatorId,
      },
    });
    if (existingMembership) {
      await tx.roomMembership.update({
        where: { id: existingMembership.id },
        data: {
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt: existingMembership.accessFromAt ?? accessFromAt,
          revokedAt: null,
        },
      });
    } else {
      await tx.roomMembership.create({
        data: {
          roomId: room.id,
          memberType: RoomMemberType.COORDINATOR,
          memberId: coordinatorId,
          status: RoomMembershipStatus.ACTIVE,
          accessFromAt,
        },
      });
    }

    return { roomId: room.id, assignment, alreadyOwnedByOther: false };
  });

  if (result.alreadyOwnedByOther || !result.assignment) {
    return null;
  }

  cancelPendingTimer(result.roomId);
  noCoordinatorOnlineRooms.delete(result.roomId);

  const dto = mapAssignmentToDTO(result.assignment);
  await realtimeHub.joinUserToRoom(coordinatorId, result.roomId);
  for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
    realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId: result.roomId });
  }
  await emitAssignmentUpdated(result.roomId, dto, undefined, null);
  return dto;
}

export async function releaseRoom(
  roomId: string,
  coordinatorId: string
): Promise<{ released: boolean }> {
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.coordinatorAssignment.updateMany({
      where: {
        roomId,
        coordinatorId,
        status: CoordinatorAssignmentStatus.ACTIVE,
      },
      data: {
        status: CoordinatorAssignmentStatus.RELEASED,
        releasedAt: now,
      },
    });

    if (updated.count === 0) {
      return false;
    }

    await tx.roomMembership.updateMany({
      where: {
        roomId,
        memberType: RoomMemberType.COORDINATOR,
        memberId: coordinatorId,
        status: RoomMembershipStatus.ACTIVE,
      },
      data: {
        status: RoomMembershipStatus.REVOKED,
        revokedAt: now,
      },
    });

    return true;
  });

  if (result) {
    await realtimeHub.disconnectUserFromRoom(coordinatorId, roomId);
    // Enter 5-minute PENDING_CLAIM window excluding the coordinator who just released
    await enqueuePendingAssignment(roomId, {
      excludeCoordinatorIds: [coordinatorId],
    });
  }

  return { released: result };
}

export async function autoCompleteAssignmentsIfNoOpenOrders(customerId: string): Promise<void> {
  const [openBookings, openJobs] = await Promise.all([
    prisma.booking.count({
      where: {
        customerId,
        status: { in: [BookingStatus.CREATED, BookingStatus.CONFIRMED] },
      },
    }),
    prisma.job.count({
      where: {
        booking: { customerId },
        status: {
          notIn: [JobStatus.CLOSED, JobStatus.ABANDONED],
        },
      },
    }),
  ]);

  if (openBookings > 0 || openJobs > 0) {
    return;
  }

  const room = await prisma.chatRoom.findUnique({ where: { customerId } });
  if (!room) return;

  const now = new Date();
  const activeAssignments = await prisma.coordinatorAssignment.findMany({
    where: { roomId: room.id, status: CoordinatorAssignmentStatus.ACTIVE },
    select: { id: true, coordinatorId: true },
  });

  if (activeAssignments.length === 0) return;

  await prisma.$transaction(async (tx) => {
    await tx.coordinatorAssignment.updateMany({
      where: { roomId: room.id, status: CoordinatorAssignmentStatus.ACTIVE },
      data: {
        status: CoordinatorAssignmentStatus.COMPLETED,
        releasedAt: now,
      },
    });

    await tx.roomMembership.updateMany({
      where: {
        roomId: room.id,
        memberType: RoomMemberType.COORDINATOR,
        status: RoomMembershipStatus.ACTIVE,
      },
      data: {
        status: RoomMembershipStatus.REVOKED,
        revokedAt: now,
      },
    });
  });

  for (const a of activeAssignments) {
    if (a.coordinatorId) {
      await realtimeHub.disconnectUserFromRoom(a.coordinatorId, room.id);
    }
  }

  await emitAssignmentUpdated(room.id, null, customerId);
}

/**
 * Resets the 5-minute pending clock for rooms that timed out while no coordinator
 * was online, as soon as any coordinator comes back online.
 */
export async function handleCoordinatorOnline(): Promise<number> {
  const cutoff = new Date(Date.now() - pendingTimeoutMs);
  const expiredOrWaiting = await prisma.coordinatorAssignment.findMany({
    where: {
      status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      OR: [
        { updatedAt: { lte: cutoff } },
        ...(noCoordinatorOnlineRooms.size > 0
          ? [{ roomId: { in: Array.from(noCoordinatorOnlineRooms) } }]
          : []),
      ],
    },
    include: {
      coordinator: { select: { displayName: true } },
      room: { select: { customerId: true } },
    },
  });

  if (expiredOrWaiting.length === 0) {
    return 0;
  }

  const now = new Date();
  let resetCount = 0;

  for (const item of expiredOrWaiting) {
    noCoordinatorOnlineRooms.delete(item.roomId);
    const updated = await prisma.coordinatorAssignment.updateMany({
      where: { id: item.id, status: CoordinatorAssignmentStatus.PENDING_CLAIM },
      data: { updatedAt: now },
    });
    if (updated.count === 0) continue;

    resetCount += 1;
    schedulePendingAutoAssign(item.roomId);
    const dto = mapAssignmentToDTO({ ...item, updatedAt: now });
    await emitAssignmentUpdated(item.roomId, dto, item.room.customerId, null);
    for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
      realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId: item.roomId });
    }
  }

  return resetCount;
}

/**
 * Periodic sweep fallback in case the server restarted and lost in-memory timers.
 */
export async function processExpiredPendingAssignments(): Promise<number> {
  const cutoff = new Date(Date.now() - pendingTimeoutMs);
  const expired = await prisma.coordinatorAssignment.findMany({
    where: {
      status: CoordinatorAssignmentStatus.PENDING_CLAIM,
      updatedAt: { lte: cutoff },
    },
    select: { roomId: true },
  });

  let processed = 0;
  for (const row of expired) {
    if (pendingTimers.has(row.roomId) || noCoordinatorOnlineRooms.has(row.roomId)) {
      continue;
    }
    await tryAutoAssignPendingRoom(row.roomId);
    processed += 1;
  }
  return processed;
}

realtimeHub.onCoordinatorOnline(async () => {
  await handleCoordinatorOnline();
});
