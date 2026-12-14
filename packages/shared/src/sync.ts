import {
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemReconciliationStatus,
  JobStatus,
  SyncStatus,
} from './enums.js';

export type SyncOperationType =
  | 'CHECK_IN'
  | 'UPDATE_JOB_STATUS'
  | 'CREATE_ITEM'
  | 'UPDATE_ITEM'
  | 'DELETE_ITEM'
  | 'INSPECT_ITEM'
  | 'ATTACH_EVIDENCE'
  | 'COMPLETE_JOB';

export interface CheckInSyncPayload {
  pickupCheckinAt: string;
  latitude?: number;
  longitude?: number;
}

export interface UpdateJobStatusSyncPayload {
  status: JobStatus;
  abandonedReason?: string;
  expectedVersion?: number;
}

export interface CreateItemSyncPayload {
  id: string;
  name: string;
  quantity: number;
  weightKg?: number | null;
  bulkyItemType?: string | null;
}

export interface UpdateItemSyncPayload {
  itemId: string;
  name?: string;
  quantity?: number;
  weightKg?: number | null;
  reconciliationStatus?: ItemReconciliationStatus;
  bulkyItemType?: string | null;
}

export interface DeleteItemSyncPayload {
  itemId: string;
}

export interface InspectItemSyncPayload {
  itemId: string;
  checkpoint: InspectionCheckpoint;
  quantity: number;
  condition: ItemCondition;
  note?: string;
  inspectedAt: string;
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
}

export interface AttachEvidenceSyncPayload {
  id: string;
  itemId?: string | null;
  type: EvidenceType;
  storageKey?: string;
  localFileKey?: string;
  mimeType: string;
  fileSize: number;
  capturedAt: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface CompleteJobSyncPayload {
  confirmedByName: string;
  signerName?: string;
  confirmedAt: string;
  note?: string;
  signatureStorageKey?: string;
  signatureLocalKey?: string;
  signatureBase64?: string;
  expectedVersion?: number;
}

export type SyncErrorCode =
  | 'OCC_CONFLICT'
  | 'INVALID_TRANSITION'
  | 'UNRESOLVED_PRICE_ADJUSTMENTS'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'SERVER_ERROR';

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
  errorCode?: SyncErrorCode;
  conflict?: boolean;
  processedAt: string;
}

export interface SyncBatchResponse {
  results: SyncOperationResult[];
  syncedAt: string;
}
