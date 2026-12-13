import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import {
  ItemReconciliationStatus,
  ItemSource,
  JobStatus,
  SyncStatus,
} from '@student-moving/shared';
import { StudentMovingLocalDatabase, localDb } from '../src/services/db';
import { FieldExecutionService } from '../src/services/field-execution.service';
import { setupWebTestEnvironment } from './setup';

setupWebTestEnvironment();

test('deleteItemOffline marks BOOKING item as MISSING instead of hard-deleting it', async () => {
  const db = new StudentMovingLocalDatabase(`test-reconcile-${Date.now()}`);
  const service = new FieldExecutionService({ db });

  const now = new Date().toISOString();
  await db.jobs.put({
    id: 'job-1',
    bookingId: 'booking-1',
    assignedStaffId: 'staff-1',
    scheduledAt: now,
    status: JobStatus.IN_PROGRESS,
    version: 1,
    pickupCheckinAt: now,
    deliveryAt: null,
    abandonedReason: null,
    createdAt: now,
    updatedAt: now,
    localSyncStatus: SyncStatus.SYNCED,
    localUpdatedAt: now,
  });

  await db.items.put({
    id: 'item-booking-1',
    jobId: 'job-1',
    name: 'Tủ lạnh',
    quantity: 2,
    declaredQuantity: 2,
    source: ItemSource.BOOKING,
    reconciliationStatus: ItemReconciliationStatus.MATCHED,
    bulkyItemType: 'REFRIGERATOR',
    weightKg: null,
    createdAt: now,
    updatedAt: now,
    inspections: [],
  });

  await service.deleteItemOffline('job-1', 'item-booking-1');

  const preserved = await db.items.get('item-booking-1');
  assert.ok(preserved, 'BOOKING item must not be hard-deleted');
  assert.equal(preserved.quantity, 0);
  assert.equal(preserved.reconciliationStatus, ItemReconciliationStatus.MISSING);

  const queued = await db.syncQueue.toArray();
  assert.equal(queued.length, 1);
  assert.equal(queued[0].type, 'UPDATE_ITEM');

  await db.delete();
  localDb.close();
});

test('updateItemOffline updates weightKg and marks BOOKING item as ADJUSTED', async () => {
  const db = new StudentMovingLocalDatabase(`test-update-${Date.now()}`);
  const service = new FieldExecutionService({ db });

  const now = new Date().toISOString();
  await db.jobs.put({
    id: 'job-2',
    bookingId: 'booking-2',
    assignedStaffId: 'staff-1',
    scheduledAt: now,
    status: JobStatus.IN_PROGRESS,
    version: 1,
    pickupCheckinAt: now,
    deliveryAt: null,
    abandonedReason: null,
    createdAt: now,
    updatedAt: now,
    localSyncStatus: SyncStatus.SYNCED,
    localUpdatedAt: now,
  });

  await db.items.put({
    id: 'item-booking-2',
    jobId: 'job-2',
    name: 'Tủ quần áo / Kệ lớn',
    quantity: 1,
    declaredQuantity: 1,
    source: ItemSource.BOOKING,
    reconciliationStatus: ItemReconciliationStatus.MATCHED,
    bulkyItemType: 'WARDROBE',
    weightKg: null,
    createdAt: now,
    updatedAt: now,
    inspections: [],
  });

  const updated = await service.updateItemOffline('job-2', 'item-booking-2', {
    quantity: 2,
    weightKg: 45,
  });

  assert.equal(updated.quantity, 2);
  assert.equal(updated.weightKg, 45);
  assert.equal(updated.reconciliationStatus, ItemReconciliationStatus.ADJUSTED);

  await db.delete();
  localDb.close();
});
