import {
  BookingStatus,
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

export async function ensurePendingAssignment(roomId: string): Promise<CoordinatorAssignmentDTO> {
  const existing = await prisma.coordinatorAssignment.findFirst({
    where: {
      roomId,
      status: {
        in: [CoordinatorAssignmentStatus.PENDING_CLAIM, CoordinatorAssignmentStatus.ACTIVE],
      },
    },
    include: { coordinator: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    return mapAssignmentToDTO(existing);
  }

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

  const customerName = room?.customer?.displayName ?? 'Khách hàng';
  const targetCoordinators = ranked.filter((c) => c.online);
  const notifyList = (targetCoordinators.length > 0 ? targetCoordinators : ranked).slice(0, 3);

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

  return mapAssignmentToDTO(created);
}

export async function listPendingQueue(): Promise<CoordinatorQueueItemDTO[]> {
  const pending = await prisma.coordinatorAssignment.findMany({
    where: { status: CoordinatorAssignmentStatus.PENDING_CLAIM },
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

  return pending.map((item) => {
    const lastMsg = item.room.messages[0] ?? null;
    return {
      assignmentId: item.id,
      roomId: item.roomId,
      customerId: item.room.customer.id,
      customerName: item.room.customer.displayName,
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
    const claimResult = await tx.coordinatorAssignment.updateMany({
      where: {
        roomId,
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
          accessFromAt: now,
        },
      });
    }

    return tx.coordinatorAssignment.findFirstOrThrow({
      where: {
        roomId,
        coordinatorId,
        status: CoordinatorAssignmentStatus.ACTIVE,
      },
      include: { coordinator: { select: { displayName: true } } },
      orderBy: { claimedAt: 'desc' },
    });
  });

  await realtimeHub.joinUserToRoom(coordinatorId, roomId);
  for (const coordId of realtimeHub.getOnlineCoordinatorIds()) {
    realtimeHub.emitToUser(coordId, 'coordinator:queue_updated', { roomId });
  }

  return mapAssignmentToDTO(updatedAssignment);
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
}
