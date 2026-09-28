import Dexie, { Table } from 'dexie';
import {
  JobModel,
  ItemModel,
  ItemInspectionModel,
  SyncQueueItem,
  SyncStatus
} from '@student-moving/shared';

export interface LocalJobRecord extends JobModel {
  localSyncStatus: SyncStatus;
  localUpdatedAt: string;
}

export class StudentMovingLocalDatabase extends Dexie {
  jobs!: Table<LocalJobRecord, string>;
  items!: Table<ItemModel, string>;
  inspections!: Table<ItemInspectionModel, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('StudentMovingOfflineDB');
    this.version(1).stores({
      jobs: 'id, assignedStaffId, status, localSyncStatus',
      items: 'id, jobId, name',
      inspections: 'id, itemId, checkpoint',
      syncQueue: 'operationId, jobId, type, status, createdAt',
    });
  }
}

export const localDb = new StudentMovingLocalDatabase();
