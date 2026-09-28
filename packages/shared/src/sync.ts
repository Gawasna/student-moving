import { SyncStatus } from './enums.js';

export type SyncOperationType =
  | 'CHECK_IN'
  | 'CREATE_ITEM'
  | 'INSPECT_ITEM'
  | 'ATTACH_EVIDENCE'
  | 'COMPLETE_JOB';

export interface SyncQueueItem<TPayload = unknown> {
  operationId: string;
  jobId: string;
  type: SyncOperationType;
  payload: TPayload;
  status: SyncStatus;
  retryCount: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncBatchRequest {
  clientId: string;
  operations: SyncQueueItem[];
}

export interface SyncOperationResult {
  operationId: string;
  success: boolean;
  error?: string;
  processedAt: string;
}

export interface SyncBatchResponse {
  results: SyncOperationResult[];
  syncedAt: string;
}
