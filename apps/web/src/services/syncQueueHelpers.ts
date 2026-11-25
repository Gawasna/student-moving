import {
  MAX_SYNC_RETRIES,
  SyncBatchResponse,
  SyncQueueItem,
  SyncStatus,
  markItemFailed,
  reconcileLocalQueue,
} from '@student-moving/shared';

export { MAX_SYNC_RETRIES };

export function getRetryableOperations(queue: SyncQueueItem[]): SyncQueueItem[] {
  return queue.filter(
    (item) =>
      item.status === SyncStatus.PENDING_SYNC ||
      item.status === SyncStatus.PENDING_RETRY ||
      item.status === SyncStatus.LOCAL
  );
}

export function applySyncFailureToQueue(
  queue: SyncQueueItem[],
  attemptedOperationIds: Set<string>,
  errorMessage: string
): SyncQueueItem[] {
  return queue.map((item) => {
    if (!attemptedOperationIds.has(item.operationId)) {
      return item;
    }
    return markItemFailed(item, errorMessage);
  });
}

export function applySyncSuccessToQueue(
  queue: SyncQueueItem[],
  attemptedOperationIds: Set<string>,
  batchResponse?: SyncBatchResponse | null
): SyncQueueItem[] {
  if (batchResponse && Array.isArray(batchResponse.results)) {
    const reconciled = reconcileLocalQueue(queue, batchResponse);
    return reconciled.filter((item) => item.status !== SyncStatus.SYNCED);
  }
  return queue.filter((item) => !attemptedOperationIds.has(item.operationId));
}
