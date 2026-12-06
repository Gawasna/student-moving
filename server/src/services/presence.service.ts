import {
  PresenceActorCounts,
  PresenceActorSnapshot,
  PresenceActorType,
  PresenceStatsResponse,
  PresenceStatus,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';

function buildCounts(total: number, items: Array<{ status: PresenceStatus }>): PresenceActorCounts {
  let online = 0;
  let away = 0;
  for (const item of items) {
    if (item.status === 'ONLINE') online += 1;
    else if (item.status === 'AWAY') away += 1;
  }
  const offline = Math.max(0, total - online - away);
  return { online, away, offline, total };
}

function sortByPresencePriority(a: PresenceActorSnapshot, b: PresenceActorSnapshot): number {
  const rank: Record<PresenceStatus, number> = { ONLINE: 0, AWAY: 1, OFFLINE: 2 };
  if (rank[a.status] !== rank[b.status]) {
    return rank[a.status] - rank[b.status];
  }
  return a.displayName.localeCompare(b.displayName, 'vi');
}

export async function getPresenceStatistics(): Promise<PresenceStatsResponse> {
  const snapshot = realtimeHub.getPresenceSnapshot();

  const [allStaff, totalCustomers] = await Promise.all([
    prisma.staff.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, phone: true, displayName: true, role: true, updatedAt: true },
      orderBy: { displayName: 'asc' },
    }),
    prisma.customer.count(),
  ]);

  const staffActors: PresenceActorSnapshot[] = [];
  const coordinatorActors: PresenceActorSnapshot[] = [];

  for (const member of allStaff) {
    const actorType: PresenceActorType = member.role === 'COORDINATOR' ? 'coordinator' : 'staff';
    const live = snapshot.get(member.id);
    const entry: PresenceActorSnapshot = {
      id: member.id,
      actorType,
      displayName: member.displayName,
      phone: member.phone,
      status: live?.status ?? 'OFFLINE',
      lastSeenAt: live?.lastSeenAt ?? null,
      lastActiveAt: live?.lastActiveAt ?? null,
      activeSockets: live?.activeSockets ?? 0,
      awayReason: live?.awayReason ?? null,
    };

    if (actorType === 'coordinator') {
      coordinatorActors.push(entry);
    } else {
      staffActors.push(entry);
    }
  }

  // Gather active customer IDs from live presence snapshot + up to 50 recent customers
  const liveCustomerIds: string[] = [];
  for (const [userId, item] of snapshot.entries()) {
    if (item.actorType === 'customer') {
      liveCustomerIds.push(userId);
    }
  }

  const [liveCustomers, recentCustomers] = await Promise.all([
    liveCustomerIds.length > 0
      ? prisma.customer.findMany({
          where: { id: { in: liveCustomerIds } },
          select: { id: true, phone: true, displayName: true, updatedAt: true },
        })
      : Promise.resolve([]),
    prisma.customer.findMany({
      where: liveCustomerIds.length > 0 ? { id: { notIn: liveCustomerIds } } : undefined,
      select: { id: true, phone: true, displayName: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);

  const customerActors: PresenceActorSnapshot[] = [...liveCustomers, ...recentCustomers].map((customer) => {
    const live = snapshot.get(customer.id);
    return {
      id: customer.id,
      actorType: 'customer',
      displayName: customer.displayName,
      phone: customer.phone,
      status: live?.status ?? 'OFFLINE',
      lastSeenAt: live?.lastSeenAt ?? null,
      lastActiveAt: live?.lastActiveAt ?? null,
      activeSockets: live?.activeSockets ?? 0,
      awayReason: live?.awayReason ?? null,
    };
  });

  // Count live online/away customers directly from snapshot so summary stays exact even when >50 customers
  let liveCustomerOnline = 0;
  let liveCustomerAway = 0;
  for (const item of snapshot.values()) {
    if (item.actorType !== 'customer') continue;
    if (item.status === 'ONLINE') liveCustomerOnline += 1;
    else if (item.status === 'AWAY') liveCustomerAway += 1;
  }

  customerActors.sort(sortByPresencePriority);
  staffActors.sort(sortByPresencePriority);
  coordinatorActors.sort(sortByPresencePriority);

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      customer: {
        online: liveCustomerOnline,
        away: liveCustomerAway,
        offline: Math.max(0, totalCustomers - liveCustomerOnline - liveCustomerAway),
        total: totalCustomers,
      },
      staff: buildCounts(staffActors.length, staffActors),
      coordinator: buildCounts(coordinatorActors.length, coordinatorActors),
    },
    actors: {
      customers: customerActors,
      staff: staffActors,
      coordinators: coordinatorActors,
    },
  };
}
