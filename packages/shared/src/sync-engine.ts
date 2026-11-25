import { SyncStatus } from './enums.js';
import { SyncQueueItem, SyncBatchRequest, SyncBatchResponse, SyncOperationResult } from './sync.js';

export const MAX_SYNC_RETRIES = 3;

/**
 * Marks an item as transitioning into in-flight sync
 */
export function markItemSyncing(item: SyncQueueItem): SyncQueueItem {
  return {
    ...item,
    status: SyncStatus.SYNCING,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Handles success acknowledgment from server
 */
export function markItemSynced(item: SyncQueueItem): SyncQueueItem {
  return {
    ...item,
    status: SyncStatus.SYNCED,
    errorMessage: undefined,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Handles failure retention policy per OFFLINE_SYNC.md Section 8:
 * - Failed mutations must NOT be discarded silently
 * - Retains mutation in queue
 * - Increments retryCount
 * - Sets status to PENDING_RETRY if within max limit, or FAILED for manual intervention
 */
export function markItemFailed(item: SyncQueueItem, error: string): SyncQueueItem {
  const nextRetryCount = item.retryCount + 1;
  const isExhausted = nextRetryCount >= MAX_SYNC_RETRIES;

  return {
    ...item,
    retryCount: nextRetryCount,
    errorMessage: error,
    status: isExhausted ? SyncStatus.FAILED : SyncStatus.PENDING_RETRY,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Filters items that are ready to be sent to the server in an outgoing batch
 */
export function getPendingSyncItems(queue: SyncQueueItem[]): SyncQueueItem[] {
  return queue.filter(
    (item) => item.status === SyncStatus.PENDING_SYNC || item.status === SyncStatus.PENDING_RETRY
  );
}

/**
 * Reconciles the local offline queue against the server SyncBatchResponse
 */
export function reconcileLocalQueue(
  localQueue: SyncQueueItem[],
  batchResponse: SyncBatchResponse
): SyncQueueItem[] {
  const resultMap = new Map<string, SyncOperationResult>();
  for (const res of batchResponse.results) {
    resultMap.set(res.operationId, res);
  }

  return localQueue.map((item) => {
    const serverResult = resultMap.get(item.operationId);
    if (!serverResult) {
      // Not included in this response, leave untouched
      return item;
    }

    if (serverResult.success) {
      return markItemSynced(item);
    }
    if (serverResult.conflict || serverResult.errorCode === 'OCC_CONFLICT') {
      return {
        ...item,
        status: SyncStatus.CONFLICT,
        errorMessage: serverResult.error || 'Version conflict detected',
        updatedAt: new Date().toISOString(),
      };
    }
    return markItemFailed(item, serverResult.error || 'Unknown sync error');
  });
}
