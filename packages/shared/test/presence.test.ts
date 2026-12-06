import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aggregatePresenceStatus } from '../src/presence.js';

describe('Shared Presence: aggregatePresenceStatus', () => {
  it('returns OFFLINE when no sockets are connected', () => {
    assert.strictEqual(aggregatePresenceStatus([]), 'OFFLINE');
  });

  it('returns ONLINE when at least one WINDOW or CAPACITOR_APP socket is ONLINE', () => {
    assert.strictEqual(
      aggregatePresenceStatus([
        { clientKind: 'WINDOW', state: 'AWAY', reason: 'TAB_HIDDEN' },
        { clientKind: 'WINDOW', state: 'ONLINE' },
      ]),
      'ONLINE'
    );
    assert.strictEqual(
      aggregatePresenceStatus([{ clientKind: 'CAPACITOR_APP', state: 'ONLINE' }]),
      'ONLINE'
    );
  });

  it('never elevates WORKER connections to ONLINE', () => {
    assert.strictEqual(
      aggregatePresenceStatus([{ clientKind: 'WORKER', state: 'ONLINE' }]),
      'AWAY'
    );
    assert.strictEqual(
      aggregatePresenceStatus([
        { clientKind: 'WORKER', state: 'ONLINE' },
        { clientKind: 'WINDOW', state: 'AWAY', reason: 'TAB_HIDDEN' },
      ]),
      'AWAY'
    );
  });

  it('returns AWAY when all UI sockets are AWAY', () => {
    assert.strictEqual(
      aggregatePresenceStatus([
        { clientKind: 'WINDOW', state: 'AWAY', reason: 'TAB_HIDDEN' },
        { clientKind: 'CAPACITOR_APP', state: 'AWAY', reason: 'APP_BACKGROUND' },
      ]),
      'AWAY'
    );
  });
});
