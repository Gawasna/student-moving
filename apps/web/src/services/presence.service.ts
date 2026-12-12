import type { Socket } from 'socket.io-client';
import type { PresenceClientKind, PresenceStatsResponse } from '@student-moving/shared';
import { authFetch } from './http';
import { resolveApiPath } from './api-url';

export interface PresenceTrackerDeps {
  doc?: Document;
  win?: Window;
  nav?: Navigator;
  clientKind?: PresenceClientKind;
}

export class PresenceService {
  private socket: Socket | null = null;
  private token: string | null = null;
  private cleanupListeners: (() => void) | null = null;
  private readonly clientKind: PresenceClientKind;

  constructor(private readonly deps: PresenceTrackerDeps = {}) {
    this.clientKind = deps.clientKind ?? 'WINDOW';
  }

  private getDoc(): Document | undefined {
    return this.deps.doc ?? (typeof document !== 'undefined' ? document : undefined);
  }

  private getWin(): Window | undefined {
    return this.deps.win ?? (typeof window !== 'undefined' ? window : undefined);
  }

  private getNav(): Navigator | undefined {
    return this.deps.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  }

  reportCurrentVisibility(): void {
    if (!this.socket) return;
    const doc = this.getDoc();
    const isHidden = doc ? doc.visibilityState === 'hidden' : false;
    this.socket.emit('presence:state', {
      state: isHidden ? 'AWAY' : 'ONLINE',
      clientKind: this.clientKind,
      reason: isHidden ? 'TAB_HIDDEN' : undefined,
    });
  }

  sendLeaveBeacon(tokenOverride?: string): boolean {
    const activeToken = tokenOverride ?? this.token;
    if (!activeToken) return false;
    const nav = this.getNav();
    const payload = JSON.stringify({ token: activeToken });

    if (nav && typeof nav.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      return nav.sendBeacon(resolveApiPath('/api/v1/presence/leave'), blob);
    }

    if (typeof fetch === 'function') {
      void fetch(resolveApiPath('/api/v1/presence/leave'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: payload,
        keepalive: true,
      }).catch(() => {});
      return true;
    }

    return false;
  }

  attach(socket: Socket, token: string): void {
    this.detach();
    this.socket = socket;
    this.token = token;

    const doc = this.getDoc();
    const win = this.getWin();

    const onVisibilityChange = () => {
      this.reportCurrentVisibility();
    };

    const onPageHide = () => {
      this.sendLeaveBeacon();
    };

    const onConnect = () => {
      this.reportCurrentVisibility();
    };

    if (doc) {
      doc.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (win) {
      win.addEventListener('pagehide', onPageHide);
    }
    socket.on('connect', onConnect);

    if (socket.connected) {
      this.reportCurrentVisibility();
    }

    this.cleanupListeners = () => {
      if (doc) {
        doc.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (win) {
        win.removeEventListener('pagehide', onPageHide);
      }
      socket.off('connect', onConnect);
    };
  }

  detach(): void {
    if (this.cleanupListeners) {
      this.cleanupListeners();
      this.cleanupListeners = null;
    }
    this.socket = null;
    this.token = null;
  }

  async fetchPresenceStats(token?: string): Promise<PresenceStatsResponse> {
    const res = await authFetch('/api/v1/presence/stats', {
      actor: 'staff',
      fallbackToken: token,
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: PresenceStatsResponse;
      error?: { message?: string };
    } | null;

    if (!res.ok || !json?.success || !json.data) {
      throw new Error(json?.error?.message || `Không thể tải thống kê trạng thái (${res.status})`);
    }
    return json.data;
  }
}

export const presenceService = new PresenceService();
