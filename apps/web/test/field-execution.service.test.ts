import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  JobModel,
  JobStatus,
  SyncStatus,
} from '@student-moving/shared';
import { StudentMovingLocalDatabase } from '../src/services/db';
import { FieldExecutionService } from '../src/services/field-execution.service';
import { MediaStorageService } from '../src/services/media-storage.service';
import { SyncService } from '../src/services/sync.service';
import { setupWebTestEnvironment } from './setup';

setupWebTestEnvironment();

function makeDemoJob(id = 'job-test-1'): JobModel {
  const now = new Date().toISOString();
  return {
    id,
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
    items: [],
  };
}

describe('FieldExecutionService & SyncService (Dexie + fake-indexeddb)', () => {
  let dbName: string;
  let db: StudentMovingLocalDatabase;
  let media: MediaStorageService;
  let service: FieldExecutionService;

  beforeEach(async () => {
    dbName = `StudentMovingTestDB_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    db = new StudentMovingLocalDatabase(dbName);
    media = new MediaStorageService({ db });
    service = new FieldExecutionService({ db, media });
    await service.seedOrMergeServerJobs([makeDemoJob('job-test-1')]);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('AC-2.1: supports offline item create/update/delete and enqueues sync operations', async () => {
    const created = await service.createItemOffline('job-test-1', 'Tu lanh mini', 1);
    assert.equal(created.name, 'Tu lanh mini');
    assert.equal(created.quantity, 1);

    const updated = await service.updateItemOffline('job-test-1', created.id, { quantity: 2 });
    assert.equal(updated.quantity, 2);

    await service.deleteItemOffline('job-test-1', created.id);
    const remaining = await db.items.where('jobId').equals('job-test-1').toArray();
    assert.equal(remaining.length, 0);

    const queue = await db.syncQueue.orderBy('createdAt').toArray();
    assert.deepEqual(
      queue.map((q) => q.type),
      ['CREATE_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM']
    );
  });

  it('AC-2.2: persists captured photo binary in Dexie localFiles across database reopen', async () => {
    const item = await service.createItemOffline('job-test-1', 'Ban hoc', 1);
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const evidence = await service.attachEvidenceOffline({
      jobId: 'job-test-1',
      itemId: item.id,
      type: EvidenceType.PICKUP,
      data: tinyPng,
      mimeType: 'image/png',
    });

    assert.equal(evidence.isUploaded, false);
    assert.ok(evidence.localFileKey);

    // Simulate closing and reopening the app database
    db.close();
    const reopenedDb = new StudentMovingLocalDatabase(dbName);
    const reopenedMedia = new MediaStorageService({ db: reopenedDb });
    try {
      const readResult = await reopenedMedia.readLocalMedia(evidence.localFileKey!);
      assert.equal(readResult.mimeType, 'image/png');
      assert.ok(readResult.blob.size > 0);
    } finally {
      reopenedDb.close();
      db = new StudentMovingLocalDatabase(dbName);
    }
  });

  it('AC-2.5: completes job atomically with confirmedByName, signerName, and signature in one Dexie transaction', async () => {
    const item = await service.createItemOffline('job-test-1', 'Ghe xoay', 1);
    await service.inspectItemOffline(
      'job-test-1',
      item.id,
      InspectionCheckpoint.PICKUP,
      ItemCondition.GOOD
    );
    await service.inspectItemOffline(
      'job-test-1',
      item.id,
      InspectionCheckpoint.DELIVERY,
      ItemCondition.GOOD
    );

    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const result = await service.completeJobOffline('job-test-1', {
      confirmedByName: 'Nguyen Van Nhan Vien',
      signerName: 'Tran Thi Sinh Vien',
      note: 'Ban giao nguyen ven',
      signatureDataUrl: tinyPng,
    });

    assert.equal(result.job.status, JobStatus.COMPLETED);
    assert.equal(result.receipt.confirmedByName, 'Nguyen Van Nhan Vien');
    assert.equal(result.signature.signerName, 'Tran Thi Sinh Vien');

    const queue = await db.syncQueue.orderBy('createdAt').toArray();
    const completeOp = queue.find((q) => q.type === 'COMPLETE_JOB');
    assert.ok(completeOp);
    assert.equal((completeOp.payload as { confirmedByName: string }).confirmedByName, 'Nguyen Van Nhan Vien');
    assert.equal((completeOp.payload as { signerName: string }).signerName, 'Tran Thi Sinh Vien');
  });

  it('retains queue items as PENDING_RETRY when SyncService encounters network errors', async () => {
    await service.createItemOffline('job-test-1', 'Quat dung', 1);

    const failingFetch: typeof fetch = async () => {
      throw new Error('Network offline');
    };
    const syncSvc = new SyncService({ db, media, fetcher: failingFetch });
    const summary = await syncSvc.runSync('fake-token');

    assert.equal(summary.syncedCount, 0);
    assert.equal(summary.failedCount, 1);

    const queue = await db.syncQueue.toArray();
    assert.equal(queue.length, 1);
    assert.equal(queue[0].status, SyncStatus.PENDING_RETRY);
    assert.equal(queue[0].retryCount, 1);
  });

  it('merges server items and evidences from Staff B even when Staff A has pending local mutations', async () => {
    const localItemA = await service.createItemOffline('job-test-1', 'Tu quan ao A', 1, 'staff-1');

    const now = new Date().toISOString();
    const serverJobFromB: JobModel = {
      ...makeDemoJob('job-test-1'),
      assignedStaffIds: ['staff-1', 'staff-2'],
      items: [
        {
          id: 'item-from-b',
          jobId: 'job-test-1',
          createdByStaffId: 'staff-2',
          name: 'May giat B',
          quantity: 1,
          createdAt: now,
          updatedAt: now,
          inspections: [
            {
              id: 'insp-from-b',
              itemId: 'item-from-b',
              inspectedByStaffId: 'staff-2',
              checkpoint: InspectionCheckpoint.PICKUP,
              quantity: 1,
              condition: ItemCondition.GOOD,
              note: 'B kiem tra',
              inspectedAt: now,
              createdAt: now,
              updatedAt: now,
            },
          ],
        },
      ],
      evidences: [
        {
          id: 'ev-from-b',
          jobId: 'job-test-1',
          itemId: 'item-from-b',
          capturedByStaffId: 'staff-2',
          type: EvidenceType.PICKUP,
          storageKey: 'evidences/job-test-1/ev-b.jpg',
          mimeType: 'image/jpeg',
          fileSize: 1234,
          capturedAt: now,
          latitude: null,
          longitude: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    };

    await service.seedOrMergeServerJobs([serverJobFromB]);

    const bundle = await service.getJobBundle('job-test-1');
    assert.equal(bundle.items.length, 2);
    assert.ok(bundle.items.some((i) => i.id === localItemA.id && i.createdByStaffId === 'staff-1'));
    assert.ok(bundle.items.some((i) => i.id === 'item-from-b' && i.createdByStaffId === 'staff-2'));
    assert.equal(bundle.inspections.length, 1);
    assert.equal(bundle.inspections[0].inspectedByStaffId, 'staff-2');
    assert.equal(bundle.evidences.length, 1);
    assert.equal(bundle.evidences[0].capturedByStaffId, 'staff-2');
  });

  it('resolves inspection conflict by overwriting with forceOverwrite=true', async () => {
    const item = await service.createItemOffline('job-test-1', 'Ban go', 1, 'staff-1');
    await service.inspectItemOffline(
      'job-test-1',
      item.id,
      InspectionCheckpoint.PICKUP,
      ItemCondition.GOOD,
      'A note',
      'staff-1'
    );

    const ops = await db.syncQueue.toArray();
    const inspectOp = ops.find((o) => o.type === 'INSPECT_ITEM')!;
    await db.syncQueue.update(inspectOp.operationId, {
      status: SyncStatus.CONFLICT,
      errorMessage: 'OCC_CONFLICT',
    });

    await service.resolveInspectionConflictOverwrite('job-test-1', inspectOp.operationId);
    const updated = await db.syncQueue.get(inspectOp.operationId);
    assert.equal(updated?.status, SyncStatus.PENDING_SYNC);
    assert.equal((updated?.payload as { forceOverwrite?: boolean }).forceOverwrite, true);
  });
});
