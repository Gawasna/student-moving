import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ItemCondition,
  SyncStatus,
  isConditionDegraded,
  reconcileLocalQueue,
  type SyncOperationType,
  type SyncQueueItem,
} from '../src/index.js';

test('isConditionDegraded detects degradation matrix accurately', () => {
  assert.equal(isConditionDegraded(ItemCondition.GOOD, ItemCondition.GOOD), false);
  assert.equal(isConditionDegraded(ItemCondition.GOOD, ItemCondition.MINOR_DAMAGE), true);
  assert.equal(isConditionDegraded(ItemCondition.GOOD, ItemCondition.DAMAGED), true);
  assert.equal(isConditionDegraded(ItemCondition.MINOR_DAMAGE, ItemCondition.DAMAGED), true);
  assert.equal(isConditionDegraded(ItemCondition.UNKNOWN, ItemCondition.DAMAGED), true);
  assert.equal(isConditionDegraded(ItemCondition.UNKNOWN, ItemCondition.MINOR_DAMAGE), false);
  assert.equal(isConditionDegraded(ItemCondition.DAMAGED, ItemCondition.GOOD), false);
  assert.equal(isConditionDegraded(null, ItemCondition.DAMAGED), false);
});

test('reconcileLocalQueue marks OCC_CONFLICT items as SyncStatus.CONFLICT without incrementing retryCount', () => {
  const types: SyncOperationType[] = ['UPDATE_ITEM', 'DELETE_ITEM', 'UPDATE_JOB_STATUS', 'COMPLETE_JOB'];
  assert.equal(types.length, 4);

  const now = new Date().toISOString();
  const queue: SyncQueueItem[] = [
    {
      operationId: 'op-conflict',
      jobId: 'job-1',
      type: 'COMPLETE_JOB',
      payload: { confirmedByName: 'Staff A', signerName: 'Student B', confirmedAt: now },
      status: SyncStatus.SYNCING,
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      operationId: 'op-retry',
      jobId: 'job-1',
      type: 'UPDATE_ITEM',
      payload: { itemId: 'item-1', quantity: 2 },
      status: SyncStatus.SYNCING,
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const next = reconcileLocalQueue(queue, {
    syncedAt: now,
    results: [
      {
        operationId: 'op-conflict',
        success: false,
        conflict: true,
        errorCode: 'OCC_CONFLICT',
        error: 'Version mismatch',
        processedAt: now,
      },
      {
        operationId: 'op-retry',
        success: false,
        errorCode: 'SERVER_ERROR',
        error: 'Temporary failure',
        processedAt: now,
      },
    ],
  });

  assert.equal(next[0].status, SyncStatus.CONFLICT);
  assert.equal(next[0].retryCount, 0);
  assert.equal(next[0].errorMessage, 'Version mismatch');

  assert.equal(next[1].status, SyncStatus.PENDING_RETRY);
  assert.equal(next[1].retryCount, 1);
});
