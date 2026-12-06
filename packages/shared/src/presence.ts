export type PresenceStatus = 'ONLINE' | 'AWAY' | 'OFFLINE';

export type PresenceClientKind = 'WINDOW' | 'CAPACITOR_APP' | 'WORKER';

export type PresenceActorType = 'customer' | 'staff' | 'coordinator';

export type PresenceAwayReason = 'TAB_HIDDEN' | 'APP_BACKGROUND' | 'IDLE' | 'WINDOW_BLUR';

export interface SocketPresenceSample {
  clientKind: PresenceClientKind;
  state: 'ONLINE' | 'AWAY';
  reason?: PresenceAwayReason | string;
}

export interface PresenceActorSnapshot {
  id: string;
  actorType: PresenceActorType;
  displayName: string;
  phone: string;
  status: PresenceStatus;
  lastSeenAt: string | null;
  lastActiveAt: string | null;
  activeSockets: number;
  awayReason?: string | null;
}

export interface PresenceActorCounts {
  online: number;
  away: number;
  offline: number;
  total: number;
}

export interface PresenceStatsSummary {
  customer: PresenceActorCounts;
  staff: PresenceActorCounts;
  coordinator: PresenceActorCounts;
}

export interface PresenceStatsResponse {
  generatedAt: string;
  summary: PresenceStatsSummary;
  actors: {
    customers: PresenceActorSnapshot[];
    staff: PresenceActorSnapshot[];
    coordinators: PresenceActorSnapshot[];
  };
}

export interface PresenceUpdatedEvent {
  userId: string;
  actorType: PresenceActorType;
  status: PresenceStatus;
  lastSeenAt: string | null;
  lastActiveAt: string | null;
  activeSockets: number;
  awayReason?: string | null;
}

export const PRESENCE_AWAY_GRACE_MS: Record<PresenceActorType, number> = {
  customer: 10_000,
  coordinator: 15_000,
  staff: 30_000,
};

export const PRESENCE_DISCONNECT_GRACE_MS = 5_000;

/**
 * Aggregates multiple socket/tab samples for one actor using priority:
 * ONLINE > AWAY > OFFLINE.
 * Connections from WORKER clients never elevate status to ONLINE.
 */
export function aggregatePresenceStatus(samples: readonly SocketPresenceSample[]): PresenceStatus {
  if (samples.length === 0) {
    return 'OFFLINE';
  }

  for (const sample of samples) {
    if (sample.clientKind !== 'WORKER' && sample.state === 'ONLINE') {
      return 'ONLINE';
    }
  }

  return 'AWAY';
}
