import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PresenceService } from '../src/services/presence.service';

function createEventTargetMock() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener(event: string, fn: () => void) {
      const set = listeners.get(event) ?? new Set();
      set.add(fn);
      listeners.set(event, set);
    },
    removeEventListener(event: string, fn: () => void) {
      listeners.get(event)?.delete(fn);
    },
    emit(event: string) {
      for (const fn of listeners.get(event) ?? []) {
        fn();
      }
    },
  };
}

describe('Frontend Service: PresenceService Tracker & Leave Beacon', () => {
  it('emits presence:state ONLINE/AWAY on visibilitychange and sends beacon on pagehide', () => {
    const docTarget = createEventTargetMock();
    const winTarget = createEventTargetMock();
    const doc = {
      visibilityState: 'visible',
      addEventListener: docTarget.addEventListener,
      removeEventListener: docTarget.removeEventListener,
    } as unknown as Document;

    const emitted: Array<{ event: string; payload: any }> = [];
    const socket = {
      connected: true,
      emit(event: string, payload: unknown) {
        emitted.push({ event, payload });
      },
      on() {},
      off() {},
    } as any;

    const beacons: Array<{ url: string; data: unknown }> = [];
    const nav = {
      sendBeacon(url: string, data: unknown) {
        beacons.push({ url, data });
        return true;
      },
    } as unknown as Navigator;

    const service = new PresenceService({
      doc,
      win: winTarget as unknown as Window,
      nav,
    });

    service.attach(socket, 'test-token-123');
    assert.strictEqual(emitted.length, 1);
    assert.deepStrictEqual(emitted[0], {
      event: 'presence:state',
      payload: { state: 'ONLINE', clientKind: 'WINDOW', reason: undefined },
    });

    (doc as unknown as { visibilityState: string }).visibilityState = 'hidden';
    docTarget.emit('visibilitychange');
    assert.strictEqual(emitted.length, 2);
    assert.deepStrictEqual(emitted[1], {
      event: 'presence:state',
      payload: { state: 'AWAY', clientKind: 'WINDOW', reason: 'TAB_HIDDEN' },
    });

    winTarget.emit('pagehide');
    assert.strictEqual(beacons.length, 1);
    assert.strictEqual(beacons[0].url, '/api/v1/presence/leave');

    service.detach();
  });
});
