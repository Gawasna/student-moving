import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SyncStatus,
  SyncQueueItem,
  SyncBatchResponse,
  MAX_SYNC_RETRIES,
  markItemSyncing,
  markItemSynced,
  markItemFailed,
  getPendingSyncItems,
  reconcileLocalQueue,
} from '../src/index.js';

/**
 * Shared Module Test: Offline Sync Engine & Queue Lifecycle
 * Ownership: packages/shared
 * Traceability:
 * - specs/foundation/ARCH-OFFLINE-SYNC-PROTOCOL.md (Section 5: Mutation Queue Lifecycle, Section 8: Failure Policy)
 */
describe('Shared Sync Subsystem: Queue Lifecycle & Retention Policy', () => {
  describe('1. Mutation Queue Item Structure & Lifecycle', () => {
    it('should distinguish logical operationId from domain jobId', () => {
      const item: SyncQueueItem<{ note: string }> = {
        operationId: 'op-uuid-1111',
        jobId: 'job-uuid-2222',
        type: 'INSPECT_ITEM',
        payload: { note: 'Trầy nhẹ mặt trước' },
        status: SyncStatus.PENDING_SYNC,
        retryCount: 0,
        createdAt: '2026-09-29T10:00:00.000Z',
        updatedAt: '2026-09-29T10:00:00.000Z',
      };

      assert.notStrictEqual(item.operationId, item.jobId);
      assert.strictEqual(item.status, SyncStatus.PENDING_SYNC);
      assert.strictEqual(item.retryCount, 0);
    });

    it('should progress through standard sync lifecycle: PENDING_SYNC -> SYNCING -> SYNCED', () => {
      const initial: SyncQueueItem = {
        operationId: 'op-001',
        jobId: 'job-001',
        type: 'CHECK_IN',
        payload: {},
        status: SyncStatus.PENDING_SYNC,
        retryCount: 0,
        createdAt: '2026-09-29T10:00:00.000Z',
        updatedAt: '2026-09-29T10:00:00.000Z',
      };

      const syncing = markItemSyncing(initial);
      assert.strictEqual(syncing.status, SyncStatus.SYNCING);

      const synced = markItemSynced(syncing);
      assert.strictEqual(synced.status, SyncStatus.SYNCED);
      assert.strictEqual(synced.errorMessage, undefined);
    });
  });

  describe('2. Failed-Operation Retention Policy (OFFLINE_SYNC.md Section 8)', () => {
    it('should retain failed mutation in local queue, increment retryCount and transition to PENDING_RETRY', () => {
      const initial: SyncQueueItem = {
        operationId: 'op-002',
        jobId: 'job-001',
        type: 'CREATE_ITEM',
        payload: { name: 'Thùng sách', quantity: 2 },
        status: SyncStatus.SYNCING,
        retryCount: 0,
        createdAt: '2026-09-29T10:00:00.000Z',
        updatedAt: '2026-09-29T10:00:00.000Z',
      };

      const errorMsg = 'ETIMEDOUT: Connection refused by gateway';
      const failed = markItemFailed(initial, errorMsg);

      assert.strictEqual(failed.status, SyncStatus.PENDING_RETRY);
      assert.strictEqual(failed.retryCount, 1);
      assert.strictEqual(failed.errorMessage, errorMsg);
      assert.strictEqual(failed.operationId, 'op-002', 'Mutation must be retained, never dropped');
    });

    it('should transition to FAILED status when retryCount reaches MAX_SYNC_RETRIES limit', () => {
      let item: SyncQueueItem = {
        operationId: 'op-003',
        jobId: 'job-001',
        type: 'INSPECT_ITEM',
        payload: {},
        status: SyncStatus.PENDING_SYNC,
        retryCount: 0,
        createdAt: '2026-09-29T10:00:00.000Z',
        updatedAt: '2026-09-29T10:00:00.000Z',
      };

      for (let attempt = 1; attempt <= MAX_SYNC_RETRIES; attempt++) {
        item = markItemFailed(item, `Network error attempt ${attempt}`);
        if (attempt < MAX_SYNC_RETRIES) {
          assert.strictEqual(item.status, SyncStatus.PENDING_RETRY);
          assert.strictEqual(item.retryCount, attempt);
        } else {
          assert.strictEqual(item.status, SyncStatus.FAILED);
          assert.strictEqual(item.retryCount, MAX_SYNC_RETRIES);
        }
      }
    });
  });

  describe('3. Batch Queue Reconciliation with Server Response', () => {
    it('should reconcile multiple mixed results (success & failure) against local queue accurately', () => {
      const localQueue: SyncQueueItem[] = [
        {
          operationId: 'op-batch-1',
          jobId: 'job-001',
          type: 'CHECK_IN',
          payload: {},
          status: SyncStatus.SYNCING,
          retryCount: 0,
          createdAt: '2026-09-29T10:00:00.000Z',
          updatedAt: '2026-09-29T10:00:00.000Z',
        },
        {
          operationId: 'op-batch-2',
          jobId: 'job-001',
          type: 'CREATE_ITEM',
          payload: { name: 'Vali', quantity: 1 },
          status: SyncStatus.SYNCING,
          retryCount: 0,
          createdAt: '2026-09-29T10:00:00.000Z',
          updatedAt: '2026-09-29T10:00:00.000Z',
        },
      ];

      const serverResponse: SyncBatchResponse = {
        results: [
          {
            operationId: 'op-batch-1',
            success: true,
            processedAt: new Date().toISOString(),
          },
          {
            operationId: 'op-batch-2',
            success: false,
            error: 'Duplicate item detected',
            processedAt: new Date().toISOString(),
          },
        ],
        syncedAt: new Date().toISOString(),
      };

      const reconciled = reconcileLocalQueue(localQueue, serverResponse);

      assert.strictEqual(reconciled.length, 2);

      const item1 = reconciled.find((i) => i.operationId === 'op-batch-1');
      assert.ok(item1);
      assert.strictEqual(item1.status, SyncStatus.SYNCED);

      const item2 = reconciled.find((i) => i.operationId === 'op-batch-2');
      assert.ok(item2);
      assert.strictEqual(item2.status, SyncStatus.PENDING_RETRY);
      assert.strictEqual(item2.retryCount, 1);
      assert.strictEqual(item2.errorMessage, 'Duplicate item detected');
    });

    it('should filter only pending and pending_retry items for next outgoing batch', () => {
      const mixedQueue: SyncQueueItem[] = [
        {
          operationId: 'op-1',
          jobId: 'j-1',
          type: 'CHECK_IN',
          payload: {},
          status: SyncStatus.SYNCED,
          retryCount: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          operationId: 'op-2',
          jobId: 'j-1',
          type: 'CREATE_ITEM',
          payload: {},
          status: SyncStatus.PENDING_SYNC,
          retryCount: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          operationId: 'op-3',
          jobId: 'j-1',
          type: 'INSPECT_ITEM',
          payload: {},
          status: SyncStatus.PENDING_RETRY,
          retryCount: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          operationId: 'op-4',
          jobId: 'j-1',
          type: 'COMPLETE_JOB',
          payload: {},
          status: SyncStatus.FAILED,
          retryCount: 3,
          createdAt: '',
          updatedAt: '',
        },
      ];

      const outgoing = getPendingSyncItems(mixedQueue);
      assert.strictEqual(outgoing.length, 2);
      assert.deepStrictEqual(
        outgoing.map((o) => o.operationId),
        ['op-2', 'op-3']
      );
    });
  });
});
