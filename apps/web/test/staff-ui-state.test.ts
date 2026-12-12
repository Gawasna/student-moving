import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STAFF_UI_STATE,
  clearStaffUiState,
  patchStaffUiState,
  readStaffUiState,
} from '../src/routes/staff/workspace/staffUiState';

function installMockStorage(): void {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mockStorage },
    configurable: true,
    writable: true,
  });
}

describe('Staff UI State Persistence', () => {
  beforeEach(() => {
    installMockStorage();
  });

  it('persists and restores all UI states scoped by staffId', () => {
    patchStaffUiState('staff-1', {
      activeTab: 'inbox',
      selectedJobId: 'job-001',
      jobSearch: 'KTX',
      jobFilterGroup: 'ACTIVE',
      inboxSelectedContactKey: 'staff:coord-1',
      inboxSearch: 'Dieu phoi',
      inboxRoleFilter: 'COORDINATOR',
      isSyncDrawerOpen: true,
      executionStepByJobId: { 'job-001': 3 },
    });

    const restored = readStaffUiState('staff-1');
    assert.equal(restored.activeTab, 'inbox');
    assert.equal(restored.selectedJobId, 'job-001');
    assert.equal(restored.jobSearch, 'KTX');
    assert.equal(restored.jobFilterGroup, 'ACTIVE');
    assert.equal(restored.inboxSelectedContactKey, 'staff:coord-1');
    assert.equal(restored.inboxSearch, 'Dieu phoi');
    assert.equal(restored.inboxRoleFilter, 'COORDINATOR');
    assert.equal(restored.isSyncDrawerOpen, true);
    assert.equal(restored.executionStepByJobId['job-001'], 3);

    // Other staff account remains isolated
    const otherStaff = readStaffUiState('staff-2');
    assert.deepEqual(otherStaff, DEFAULT_STAFF_UI_STATE);
  });

  it('merges executionStepByJobId without overwriting other jobs and clears on logout', () => {
    patchStaffUiState('staff-1', { executionStepByJobId: { 'job-a': 2 } });
    patchStaffUiState('staff-1', { executionStepByJobId: { 'job-b': 4 } });

    const restored = readStaffUiState('staff-1');
    assert.equal(restored.executionStepByJobId['job-a'], 2);
    assert.equal(restored.executionStepByJobId['job-b'], 4);

    clearStaffUiState('staff-1');
    assert.deepEqual(readStaffUiState('staff-1'), DEFAULT_STAFF_UI_STATE);
  });

  it('falls back safely when stored JSON is corrupted or contains invalid enum values', () => {
    (globalThis as unknown as { window: { localStorage: Storage } }).window.localStorage.setItem(
      'staff.uiState.staff-1',
      '{broken-json'
    );
    assert.deepEqual(readStaffUiState('staff-1'), DEFAULT_STAFF_UI_STATE);

    (globalThis as unknown as { window: { localStorage: Storage } }).window.localStorage.setItem(
      'staff.uiState.staff-1',
      JSON.stringify({
        activeTab: 'unknown-tab',
        jobFilterGroup: 'BAD',
        inboxRoleFilter: 'INVALID',
        executionStepByJobId: { 'job-1': 99, 'job-2': 2 },
      })
    );
    const sanitized = readStaffUiState('staff-1');
    assert.equal(sanitized.activeTab, 'jobs');
    assert.equal(sanitized.jobFilterGroup, 'ALL');
    assert.equal(sanitized.inboxRoleFilter, 'ALL');
    assert.equal(sanitized.executionStepByJobId['job-1'], undefined);
    assert.equal(sanitized.executionStepByJobId['job-2'], 2);
  });
});
