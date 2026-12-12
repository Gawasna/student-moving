import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import {
  AuthPrincipal,
  PRESENCE_AWAY_GRACE_MS,
  PRESENCE_DISCONNECT_GRACE_MS,
  PresenceActorType,
  PresenceClientKind,
  PresenceStatus,
  PresenceUpdatedEvent,
  RoomMembershipStatus,
  SocketPresenceSample,
  aggregatePresenceStatus,
  verifyJwt,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';
import { isSessionActive } from '../services/auth-session.service';
import { classifyError } from '../utils/error-classifier';
import { createLogger } from '../utils/logger';

const realtimeLogger = createLogger('SocketIO');

interface AuthenticatedSocket extends Socket {
  user?: AuthPrincipal;
}

interface SocketPresenceEntry extends SocketPresenceSample {
  socketId: string;
  userId: string;
  actorType: PresenceActorType;
  awayTimer?: NodeJS.Timeout;
  connectedAt: string;
  lastSeenAt: string;
}

export interface ActorPresenceSnapshotItem {
  userId: string;
  actorType: PresenceActorType;
  status: PresenceStatus;
  lastSeenAt: string | null;
  lastActiveAt: string | null;
  activeSockets: number;
  awayReason: string | null;
  disconnectTimer?: NodeJS.Timeout;
}

const onlineUsers = new Map<string, Set<string>>();
const onlineCoordinators = new Set<string>();
type CoordinatorOnlineListener = (coordinatorId: string) => void | Promise<void>;
const coordinatorOnlineListeners = new Set<CoordinatorOnlineListener>();
const presenceSockets = new Map<string, SocketPresenceEntry>();
const actorPresenceMap = new Map<string, ActorPresenceSnapshotItem>();
let ioInstance: SocketIOServer | null = null;

const COORDINATOR_PRESENCE_ROOM = 'role:coordinator';

function normalizeClientKind(raw: unknown): PresenceClientKind {
  if (raw === 'CAPACITOR_APP' || raw === 'WORKER') return raw;
  return 'WINDOW';
}

function getSocketsForUser(userId: string): SocketPresenceEntry[] {
  const socketIds = onlineUsers.get(userId);
  if (!socketIds) return [];
  const entries: SocketPresenceEntry[] = [];
  for (const sid of socketIds) {
    const entry = presenceSockets.get(sid);
    if (entry) entries.push(entry);
  }
  return entries;
}

function emitPresenceUpdated(snapshot: ActorPresenceSnapshotItem): void {
  if (!ioInstance) return;
  const event: PresenceUpdatedEvent = {
    userId: snapshot.userId,
    actorType: snapshot.actorType,
    status: snapshot.status,
    lastSeenAt: snapshot.lastSeenAt,
    lastActiveAt: snapshot.lastActiveAt,
    activeSockets: snapshot.activeSockets,
    awayReason: snapshot.awayReason,
  };
  ioInstance.to(COORDINATOR_PRESENCE_ROOM).emit('presence:updated', event);
}

function recomputeActorPresence(userId: string, actorType: PresenceActorType): ActorPresenceSnapshotItem {
  const nowIso = new Date().toISOString();
  const entries = getSocketsForUser(userId);
  const prev = actorPresenceMap.get(userId);
  const nextStatus = aggregatePresenceStatus(entries);

  let awayReason: string | null = null;
  if (nextStatus === 'AWAY') {
    const firstWithReason = entries.find((e) => e.reason);
    awayReason = firstWithReason?.reason ?? 'TAB_HIDDEN';
  }

  const nextLastActiveAt =
    nextStatus === 'ONLINE'
      ? nowIso
      : prev?.lastActiveAt ?? (nextStatus === 'AWAY' ? null : nowIso);

  const nextSnapshot: ActorPresenceSnapshotItem = {
    userId,
    actorType,
    status: nextStatus,
    lastSeenAt: entries.length > 0 ? nowIso : prev?.lastSeenAt ?? nowIso,
    lastActiveAt: nextLastActiveAt,
    activeSockets: entries.length,
    awayReason,
    disconnectTimer: prev?.disconnectTimer,
  };

  actorPresenceMap.set(userId, nextSnapshot);

  if (!prev || prev.status !== nextSnapshot.status || prev.activeSockets !== nextSnapshot.activeSockets) {
    emitPresenceUpdated(nextSnapshot);
  }

  return nextSnapshot;
}

async function resolvePrincipalFromToken(token: string): Promise<AuthPrincipal | null> {
  if (!token) return null;

  if (token.startsWith('mock-jwt-customer-')) {
    const id = token.replace('mock-jwt-customer-', '');
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) return null;
    return {
      id: customer.id,
      phone: customer.phone,
      displayName: customer.displayName,
      role: 'customer',
    };
  }

  if (token.startsWith('mock-jwt-staff-')) {
    const id = token.replace('mock-jwt-staff-', '');
    const staff = await prisma.staff.findUnique({ where: { id } });
    if (!staff || staff.status === 'INACTIVE') return null;
    return {
      id: staff.id,
      phone: staff.phone,
      displayName: staff.displayName,
      role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
      status: staff.status,
    };
  }

  if (token.startsWith('mock-jwt-coordinator-')) {
    const id = token.replace('mock-jwt-coordinator-', '');
    const staff = await prisma.staff.findUnique({ where: { id } });
    if (!staff || staff.status === 'INACTIVE' || staff.role !== 'COORDINATOR') return null;
    return {
      id: staff.id,
      phone: staff.phone,
      displayName: staff.displayName,
      role: 'coordinator',
      status: staff.status,
    };
  }

  let payload;
  try {
    payload = await verifyJwt(token, ENV.AUTH_SECRET);
  } catch {
    return null;
  }
  if (!payload) return null;
  if (payload.sid) {
    const active = await isSessionActive(payload.sid);
    if (!active) return null;
  }
  if (payload.role === 'customer') {
    const customer = await prisma.customer.findUnique({ where: { id: payload.sub } });
    if (!customer) return null;
    return {
      id: customer.id,
      phone: customer.phone,
      displayName: customer.displayName,
      role: 'customer',
      sid: payload.sid,
    };
  }

  const staff = await prisma.staff.findUnique({ where: { id: payload.sub } });
  if (!staff || staff.status === 'INACTIVE') return null;
  return {
    id: staff.id,
    phone: staff.phone,
    displayName: staff.displayName,
    role: staff.role === 'COORDINATOR' ? 'coordinator' : 'staff',
    status: staff.status,
    sid: payload.sid,
  };
}

export function initRealtime(httpServer: HttpServer): SocketIOServer {
  if (ioInstance) return ioInstance;

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const rawToken =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '');
      const principal = await resolvePrincipalFromToken(rawToken.trim());
      if (!principal) {
        next(new Error('AUTH_REQUIRED'));
        return;
      }
      socket.user = principal;
      next();
    } catch (error) {
      const classified = classifyError(error);
      realtimeLogger.warn('Socket auth middleware failed', {
        code: classified.code,
        detail: classified.message,
      });
      next(error as Error);
    }
  });

  io.on('connection', async (socket: AuthenticatedSocket) => {
    const user = socket.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    realtimeLogger.info('Client connected', {
      userId: user.id,
      role: user.role,
      socketId: socket.id,
    });

    const sockets = onlineUsers.get(user.id) ?? new Set<string>();
    sockets.add(socket.id);
    onlineUsers.set(user.id, sockets);

    const existingActor = actorPresenceMap.get(user.id);
    if (existingActor?.disconnectTimer) {
      clearTimeout(existingActor.disconnectTimer);
      existingActor.disconnectTimer = undefined;
    }

    const clientKind = normalizeClientKind(socket.handshake.auth?.clientKind);
    const nowIso = new Date().toISOString();
    const initialState: 'ONLINE' | 'AWAY' = clientKind === 'WORKER' ? 'AWAY' : 'ONLINE';
    presenceSockets.set(socket.id, {
      socketId: socket.id,
      userId: user.id,
      actorType: user.role as PresenceActorType,
      clientKind,
      state: initialState,
      reason: clientKind === 'WORKER' ? 'WORKER_BACKGROUND' : undefined,
      connectedAt: nowIso,
      lastSeenAt: nowIso,
    });

    if (user.role === 'coordinator') {
      onlineCoordinators.add(user.id);
      await socket.join(COORDINATOR_PRESENCE_ROOM);
      for (const listener of coordinatorOnlineListeners) {
        void Promise.resolve(listener(user.id)).catch((err) => {
          console.error('[socket] onCoordinatorOnline listener error:', err);
        });
      }
    }

    recomputeActorPresence(user.id, user.role as PresenceActorType);

    await socket.join(`user:${user.id}`);

    // Auto-join active chat rooms for this user
    const activeMemberships = await prisma.roomMembership.findMany({
      where: {
        memberId: user.id,
        status: RoomMembershipStatus.ACTIVE,
      },
      select: { roomId: true },
    });

    for (const membership of activeMemberships) {
      await socket.join(`room:${membership.roomId}`);
    }

    socket.on('chat:join', async (roomId: string) => {
      if (!roomId || typeof roomId !== 'string') return;
      const active = await prisma.roomMembership.findFirst({
        where: {
          roomId,
          memberId: user.id,
          status: RoomMembershipStatus.ACTIVE,
        },
      });
      if (active) {
        await socket.join(`room:${roomId}`);
      }
    });

    socket.on('chat:leave', async (roomId: string) => {
      if (!roomId || typeof roomId !== 'string') return;
      await socket.leave(`room:${roomId}`);
    });

    socket.on(
      'presence:state',
      (payload: { state?: 'ONLINE' | 'AWAY'; clientKind?: PresenceClientKind; reason?: string; immediate?: boolean }) => {
        if (!payload || (payload.state !== 'ONLINE' && payload.state !== 'AWAY')) return;
        realtimeHub.reportClientState(user.id, socket.id, user.role as PresenceActorType, {
          state: payload.state,
          clientKind: payload.clientKind,
          reason: payload.reason,
          immediate: Boolean(payload.immediate && (process.env.NODE_ENV === 'test' || ENV.NODE_ENV === 'test')),
        });
      }
    );

    socket.on('disconnect', (reason) => {
      realtimeLogger.info('Client disconnected', {
        userId: user.id,
        role: user.role,
        socketId: socket.id,
        reason,
      });
      const entry = presenceSockets.get(socket.id);
      if (entry?.awayTimer) {
        clearTimeout(entry.awayTimer);
      }
      presenceSockets.delete(socket.id);

      const userSockets = onlineUsers.get(user.id);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUsers.delete(user.id);
          onlineCoordinators.delete(user.id);

          const prev = actorPresenceMap.get(user.id);
          const nowIso = new Date().toISOString();
          if (prev?.disconnectTimer) {
            clearTimeout(prev.disconnectTimer);
          }
          const timer = setTimeout(() => {
            if ((onlineUsers.get(user.id)?.size ?? 0) === 0) {
              const current = actorPresenceMap.get(user.id);
              if (current) {
                current.disconnectTimer = undefined;
              }
              recomputeActorPresence(user.id, user.role as PresenceActorType);
            }
          }, PRESENCE_DISCONNECT_GRACE_MS);
          timer.unref?.();

          actorPresenceMap.set(user.id, {
            userId: user.id,
            actorType: user.role as PresenceActorType,
            status: prev?.status ?? 'AWAY',
            lastSeenAt: nowIso,
            lastActiveAt: prev?.lastActiveAt ?? nowIso,
            activeSockets: 0,
            awayReason: prev?.awayReason ?? null,
            disconnectTimer: timer,
          });
          return;
        }
      }

      recomputeActorPresence(user.id, user.role as PresenceActorType);
    });
  });

  ioInstance = io;
  return io;
}

export const realtimeHub = {
  isUserOnline(userId: string): boolean {
    const sockets = onlineUsers.get(userId);
    return Boolean(sockets && sockets.size > 0);
  },

  isUserActivelyViewing(userId: string): boolean {
    return this.getPresenceStatus(userId) === 'ONLINE';
  },

  getPresenceStatus(userId: string): PresenceStatus {
    const entries = getSocketsForUser(userId);
    if (entries.length > 0) {
      return aggregatePresenceStatus(entries);
    }
    const cached = actorPresenceMap.get(userId);
    return cached?.status ?? 'OFFLINE';
  },

  reportClientState(
    userId: string,
    socketId: string,
    actorType: PresenceActorType,
    input: {
      state: 'ONLINE' | 'AWAY';
      clientKind?: PresenceClientKind;
      reason?: string;
      immediate?: boolean;
    }
  ): void {
    const entry = presenceSockets.get(socketId);
    if (!entry || entry.userId !== userId) return;

    if (input.clientKind) {
      entry.clientKind = normalizeClientKind(input.clientKind);
    }
    entry.lastSeenAt = new Date().toISOString();

    const effectiveState: 'ONLINE' | 'AWAY' = entry.clientKind === 'WORKER' ? 'AWAY' : input.state;

    if (entry.awayTimer) {
      clearTimeout(entry.awayTimer);
      entry.awayTimer = undefined;
    }

    if (effectiveState === 'ONLINE') {
      entry.state = 'ONLINE';
      entry.reason = undefined;
      recomputeActorPresence(userId, actorType);
      return;
    }

    const graceMs = input.immediate ? 0 : PRESENCE_AWAY_GRACE_MS[actorType];
    if (graceMs <= 0) {
      entry.state = 'AWAY';
      entry.reason = input.reason ?? 'TAB_HIDDEN';
      recomputeActorPresence(userId, actorType);
      return;
    }

    entry.awayTimer = setTimeout(() => {
      entry.awayTimer = undefined;
      if (!presenceSockets.has(socketId)) return;
      entry.state = 'AWAY';
      entry.reason = input.reason ?? 'TAB_HIDDEN';
      recomputeActorPresence(userId, actorType);
    }, graceMs);
    entry.awayTimer.unref?.();
  },

  markUserLeaving(userId: string): void {
    const entries = getSocketsForUser(userId);
    let actorType: PresenceActorType = actorPresenceMap.get(userId)?.actorType ?? 'customer';
    for (const entry of entries) {
      actorType = entry.actorType;
      if (entry.awayTimer) {
        clearTimeout(entry.awayTimer);
        entry.awayTimer = undefined;
      }
      if (entry.clientKind !== 'WORKER') {
        entry.state = 'AWAY';
        entry.reason = 'TAB_HIDDEN';
        entry.lastSeenAt = new Date().toISOString();
      }
    }
    const existing = actorPresenceMap.get(userId);
    if (existing?.disconnectTimer) {
      clearTimeout(existing.disconnectTimer);
      existing.disconnectTimer = undefined;
    }
    recomputeActorPresence(userId, actorType);
  },

  getPresenceSnapshot(): Map<string, Omit<ActorPresenceSnapshotItem, 'disconnectTimer'>> {
    const copy = new Map<string, Omit<ActorPresenceSnapshotItem, 'disconnectTimer'>>();
    for (const [userId, item] of actorPresenceMap.entries()) {
      const { disconnectTimer: _ignored, ...rest } = item;
      copy.set(userId, rest);
    }
    return copy;
  },

  getOnlineCoordinatorIds(): string[] {
    return Array.from(onlineCoordinators);
  },

  isCoordinatorOnline(coordinatorId: string): boolean {
    return onlineCoordinators.has(coordinatorId);
  },

  onCoordinatorOnline(listener: CoordinatorOnlineListener): () => void {
    coordinatorOnlineListeners.add(listener);
    return () => {
      coordinatorOnlineListeners.delete(listener);
    };
  },

  emitToUser(userId: string, event: string, payload: unknown): void {
    ioInstance?.to(`user:${userId}`).emit(event, payload);
  },

  emitToCoordinators(event: string, payload: unknown): void {
    ioInstance?.to(COORDINATOR_PRESENCE_ROOM).emit(event, payload);
  },

  emitToRoom(roomId: string, event: string, payload: unknown): void {
    ioInstance?.to(`room:${roomId}`).emit(event, payload);
  },

  async joinUserToRoom(userId: string, roomId: string): Promise<void> {
    if (!ioInstance) return;
    const socketIds = onlineUsers.get(userId);
    if (!socketIds) return;
    for (const socketId of socketIds) {
      const sock = ioInstance.sockets.sockets.get(socketId);
      if (sock) {
        await sock.join(`room:${roomId}`);
      }
    }
  },

  async disconnectUserFromRoom(userId: string, roomId: string): Promise<void> {
    if (!ioInstance) return;
    const socketIds = onlineUsers.get(userId);
    if (!socketIds) return;
    for (const socketId of socketIds) {
      const sock = ioInstance.sockets.sockets.get(socketId);
      if (sock) {
        await sock.leave(`room:${roomId}`);
        sock.emit('chat:access_revoked', { roomId });
      }
    }
  },
};
