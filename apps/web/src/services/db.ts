import Dexie, { Table } from 'dexie';
import {
  JobModel,
  ItemModel,
  ItemInspectionModel,
  LocalEvidenceRecord,
  LocalCompletionReceiptRecord,
  LocalSignatureRecord,
  SyncQueueItem,
  SyncStatus,
} from '@student-moving/shared';

export interface LocalJobRecord extends JobModel {
  localSyncStatus: SyncStatus;
  localUpdatedAt: string;
}

export interface LocalFileBlobRecord {
  key: string;
  blob: Blob;
  mimeType: string;
  createdAt: string;
}

export class StudentMovingLocalDatabase extends Dexie {
  jobs!: Table<LocalJobRecord, string>;
  items!: Table<ItemModel, string>;
  inspections!: Table<ItemInspectionModel, string>;
  evidences!: Table<LocalEvidenceRecord, string>;
  completionReceipts!: Table<LocalCompletionReceiptRecord, string>;
  signatures!: Table<LocalSignatureRecord, string>;
  localFiles!: Table<LocalFileBlobRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor(dbName = 'StudentMovingOfflineDB') {
    super(dbName);
    this.version(1).stores({
      jobs: 'id, assignedStaffId, status, localSyncStatus',
      items: 'id, jobId, name',
      inspections: 'id, itemId, checkpoint',
      syncQueue: 'operationId, jobId, type, status, createdAt',
    });

    this.version(2).stores({
      jobs: 'id, assignedStaffId, status, localSyncStatus',
      items: 'id, jobId, name',
      inspections: 'id, itemId, checkpoint, [itemId+checkpoint]',
      evidences: 'id, jobId, itemId, type, isUploaded, localSyncStatus',
      completionReceipts: 'id, jobId, localSyncStatus',
      signatures: 'id, receiptId, isUploaded, localSyncStatus',
      localFiles: 'key, createdAt',
      syncQueue: 'operationId, jobId, type, status, createdAt',
    });
  }
}

export const localDb = new StudentMovingLocalDatabase();
