import {
  AttachEvidenceSyncPayload,
  CheckInSyncPayload,
  CompleteJobSyncPayload,
  CreateItemSyncPayload,
  DeleteItemSyncPayload,
  EndpointPresence,
  EvidenceReviewStatus,
  EvidenceType,
  InspectItemSyncPayload,
  InspectionCheckpoint,
  ItemCondition,
  ItemInspectionModel,
  ItemModel,
  ItemReconciliationStatus,
  ItemSource,
  JobModel,
  JobStatus,
  LocalCompletionReceiptRecord,
  LocalEvidenceRecord,
  LocalSignatureRecord,
  SyncOperationType,
  SyncQueueItem,
  SyncStatus,
  UpdateItemSyncPayload,
  UpdateJobStatusSyncPayload,
  canTransitionJob,
} from '@student-moving/shared';
import { LocalJobRecord, localDb, StudentMovingLocalDatabase } from './db';
import { MediaStorageService, mediaStorageService } from './media-storage.service';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildSyncItem<TPayload>(
  jobId: string,
  type: SyncOperationType,
  payload: TPayload
): SyncQueueItem<TPayload> {
  const now = new Date().toISOString();
  return {
    operationId: generateId(),
    jobId,
    type,
    payload,
    status: SyncStatus.PENDING_SYNC,
    retryCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export class FieldExecutionService {
  private readonly db: StudentMovingLocalDatabase;
  private readonly media: MediaStorageService;

  constructor(deps?: { db?: StudentMovingLocalDatabase; media?: MediaStorageService }) {
    this.db = deps?.db ?? localDb;
    this.media = deps?.media ?? mediaStorageService;
  }

  async seedOrMergeServerJobs(serverJobs: JobModel[]): Promise<void> {
    const now = new Date().toISOString();
    await this.db.transaction(
      'rw',
      [
        this.db.jobs,
        this.db.items,
        this.db.inspections,
        this.db.evidences,
        this.db.completionReceipts,
        this.db.signatures,
        this.db.syncQueue,
      ],
      async () => {
        for (const job of serverJobs) {
          const activeOps = await this.db.syncQueue
            .where('jobId')
            .equals(job.id)
            .filter(
              (op) =>
                op.status === SyncStatus.PENDING_SYNC ||
                op.status === SyncStatus.PENDING_RETRY ||
                op.status === SyncStatus.SYNCING ||
                op.status === SyncStatus.CONFLICT
            )
            .toArray();

          const hasPendingJobMeta = activeOps.some(
            (op) =>
              op.type === 'CHECK_IN' ||
              op.type === 'UPDATE_JOB_STATUS' ||
              op.type === 'COMPLETE_JOB'
          );
          const pendingItemIds = new Set<string>();
          const deletedItemIds = new Set<string>();
          const pendingInspectionKeys = new Set<string>();
          const pendingEvidenceIds = new Set<string>();

          for (const op of activeOps) {
            if (op.type === 'CREATE_ITEM') {
              const p = op.payload as CreateItemSyncPayload;
              if (p?.id) pendingItemIds.add(p.id);
            } else if (op.type === 'UPDATE_ITEM') {
              const p = op.payload as UpdateItemSyncPayload;
              if (p?.itemId) pendingItemIds.add(p.itemId);
            } else if (op.type === 'DELETE_ITEM') {
              const p = op.payload as DeleteItemSyncPayload;
              if (p?.itemId) {
                pendingItemIds.add(p.itemId);
                deletedItemIds.add(p.itemId);
              }
            } else if (op.type === 'INSPECT_ITEM') {
              const p = op.payload as InspectItemSyncPayload;
              if (p?.itemId && p?.checkpoint) {
                pendingInspectionKeys.add(`${p.itemId}:${p.checkpoint}`);
              }
            } else if (op.type === 'ATTACH_EVIDENCE') {
              const p = op.payload as AttachEvidenceSyncPayload;
              if (p?.id) pendingEvidenceIds.add(p.id);
            }
          }

          if (!hasPendingJobMeta) {
            const localJob: LocalJobRecord = {
              ...job,
              localSyncStatus:
                activeOps.length > 0 ? SyncStatus.PENDING_SYNC : SyncStatus.SYNCED,
              localUpdatedAt: now,
            };
            await this.db.jobs.put(localJob);
          } else {
            const existingJob = await this.db.jobs.get(job.id);
            if (existingJob) {
              await this.db.jobs.put({
                ...existingJob,
                assignedStaff: job.assignedStaff ?? existingJob.assignedStaff,
                assignedStaffIds: job.assignedStaffIds ?? existingJob.assignedStaffIds,
                assignedStaffList: job.assignedStaffList ?? existingJob.assignedStaffList,
                booking: job.booking ?? existingJob.booking,
              });
            }
          }

          for (const item of job.items || []) {
            if (!pendingItemIds.has(item.id) && !deletedItemIds.has(item.id)) {
              await this.db.items.put(item);
            }
            for (const insp of item.inspections || []) {
              const inspKey = `${insp.itemId}:${insp.checkpoint}`;
              if (!deletedItemIds.has(item.id) && !pendingInspectionKeys.has(inspKey)) {
                await this.db.inspections.put(insp);
              }
            }
          }

          for (const ev of job.evidences || []) {
            if (pendingEvidenceIds.has(ev.id)) continue;
            const existing = await this.db.evidences.get(ev.id);
            await this.db.evidences.put({
              ...ev,
              isUploaded: true,
              localUri: existing?.localUri,
              localFileKey: existing?.localFileKey,
              localSyncStatus: SyncStatus.SYNCED,
            });
          }

          if (!hasPendingJobMeta && job.completionReceipt) {
            await this.db.completionReceipts.put({
              ...job.completionReceipt,
              localSyncStatus: SyncStatus.SYNCED,
            });
            if (job.completionReceipt.signature) {
              await this.db.signatures.put({
                ...job.completionReceipt.signature,
                isUploaded: true,
                localSyncStatus: SyncStatus.SYNCED,
              });
            }
          }
        }

        // Prune stale local jobs that no longer belong to the current staff on the server
        const serverJobIds = new Set(serverJobs.map((j) => j.id));
        const existingLocalJobs = await this.db.jobs.toArray();
        for (const localJob of existingLocalJobs) {
          if (serverJobIds.has(localJob.id)) continue;
          const pendingForJob = await this.db.syncQueue
            .where('jobId')
            .equals(localJob.id)
            .filter(
              (op) =>
                op.status === SyncStatus.PENDING_SYNC ||
                op.status === SyncStatus.PENDING_RETRY ||
                op.status === SyncStatus.SYNCING ||
                op.status === SyncStatus.CONFLICT
            )
            .count();
          if (pendingForJob > 0) continue;

          await this.db.jobs.delete(localJob.id);
          await this.db.items.where('jobId').equals(localJob.id).delete();
          await this.db.inspections.where('jobId').equals(localJob.id).delete();
          await this.db.evidences.where('jobId').equals(localJob.id).delete();
          await this.db.completionReceipts.where('jobId').equals(localJob.id).delete();
          await this.db.signatures.where('jobId').equals(localJob.id).delete();
        }
      }
    );
  }

  async clearLocalWorkspaceData(): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.jobs,
        this.db.items,
        this.db.inspections,
        this.db.evidences,
        this.db.completionReceipts,
        this.db.signatures,
        this.db.syncQueue,
      ],
      async () => {
        await this.db.jobs.clear();
        await this.db.items.clear();
        await this.db.inspections.clear();
        await this.db.evidences.clear();
        await this.db.completionReceipts.clear();
        await this.db.signatures.clear();
        await this.db.syncQueue.clear();
      }
    );
  }

  async getJobBundle(jobId: string): Promise<{
    job: LocalJobRecord | undefined;
    items: ItemModel[];
    inspections: ItemInspectionModel[];
    evidences: LocalEvidenceRecord[];
    receipt: LocalCompletionReceiptRecord | undefined;
    signature: LocalSignatureRecord | undefined;
  }> {
    const [job, items, evidences, receipt] = await Promise.all([
      this.db.jobs.get(jobId),
      this.db.items.where('jobId').equals(jobId).toArray(),
      this.db.evidences.where('jobId').equals(jobId).toArray(),
      this.db.completionReceipts.where('jobId').equals(jobId).first(),
    ]);

    const itemIds = items.map((i) => i.id);
    const inspections =
      itemIds.length > 0
        ? await this.db.inspections.where('itemId').anyOf(itemIds).toArray()
        : [];
    const signature = receipt
      ? await this.db.signatures.where('receiptId').equals(receipt.id).first()
      : undefined;

    return { job, items, inspections, evidences, receipt, signature };
  }

  async checkInJobOffline(jobId: string): Promise<LocalJobRecord> {
    const now = new Date().toISOString();
    const coords = await this.media.getCurrentCoordinates();
    return this.db.transaction('rw', [this.db.jobs, this.db.syncQueue], async () => {
      const job = await this.db.jobs.get(jobId);
      if (!job) throw new Error(`Job ${jobId} not found locally`);
      if (job.status !== JobStatus.ASSIGNED) {
        return job;
      }
      const check = canTransitionJob(job.status, JobStatus.IN_PROGRESS);
      if (!check.allowed) throw new Error(check.reason);
      const updated: LocalJobRecord = {
        ...job,
        status: JobStatus.IN_PROGRESS,
        version: job.version + 1,
        pickupCheckinAt: job.pickupCheckinAt ?? now,
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
        updatedAt: now,
      };
      await this.db.jobs.put(updated);
      await this.db.syncQueue.put(
        buildSyncItem<CheckInSyncPayload>(jobId, 'CHECK_IN', {
          pickupCheckinAt: updated.pickupCheckinAt!,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
        })
      );
      return updated;
    });
  }

  async advanceJobStatusOffline(jobId: string, targetStatus: JobStatus): Promise<LocalJobRecord> {
    const now = new Date().toISOString();
    return this.db.transaction('rw', [this.db.jobs, this.db.syncQueue], async () => {
      const job = await this.db.jobs.get(jobId);
      if (!job) throw new Error(`Job ${jobId} not found locally`);
      const check = canTransitionJob(job.status, targetStatus);
      if (!check.allowed) {
        throw new Error(check.reason || `Cannot transition from ${job.status} to ${targetStatus}`);
      }
      const expectedVersion = job.version;
      const updated: LocalJobRecord = {
        ...job,
        status: targetStatus,
        version: job.version + 1,
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
        updatedAt: now,
      };
      await this.db.jobs.put(updated);
      await this.db.syncQueue.put(
        buildSyncItem<UpdateJobStatusSyncPayload>(jobId, 'UPDATE_JOB_STATUS', {
          status: targetStatus,
          expectedVersion,
        })
      );
      return updated;
    });
  }

  async abandonJobOffline(jobId: string, abandonedReason: string): Promise<LocalJobRecord> {
    const trimmed = abandonedReason.trim();
    if (trimmed.length < 5) {
      throw new Error('Lý do bỏ dở công việc phải có ít nhất 5 ký tự');
    }
    const now = new Date().toISOString();
    return this.db.transaction('rw', [this.db.jobs, this.db.syncQueue], async () => {
      const job = await this.db.jobs.get(jobId);
      if (!job) throw new Error(`Job ${jobId} not found locally`);
      const check = canTransitionJob(job.status, JobStatus.ABANDONED, { abandonedReason: trimmed });
      if (!check.allowed) {
        throw new Error(check.reason || 'Không thể bỏ dở công việc ở trạng thái hiện tại');
      }
      const expectedVersion = job.version;
      const updated: LocalJobRecord = {
        ...job,
        status: JobStatus.ABANDONED,
        version: job.version + 1,
        abandonedReason: trimmed,
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
        updatedAt: now,
      };
      await this.db.jobs.put(updated);
      await this.db.syncQueue.put(
        buildSyncItem<UpdateJobStatusSyncPayload>(jobId, 'UPDATE_JOB_STATUS', {
          status: JobStatus.ABANDONED,
          abandonedReason: trimmed,
          expectedVersion,
        })
      );
      return updated;
    });
  }

  async createItemOffline(
    jobId: string,
    name: string,
    quantity: number,
    staffId?: string,
    options?: { weightKg?: number | null; bulkyItemType?: string | null }
  ): Promise<ItemModel> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Tên đồ đạc không được để trống');
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Số lượng phải là số nguyên lớn hơn 0');
    }

    const now = new Date().toISOString();
    const item: ItemModel = {
      id: generateId(),
      jobId,
      createdByStaffId: staffId ?? null,
      name: trimmed,
      quantity,
      source: ItemSource.STAFF_ADDED,
      reconciliationStatus: ItemReconciliationStatus.EXTRA,
      declaredQuantity: null,
      bulkyItemType: options?.bulkyItemType ?? null,
      weightKg: options?.weightKg ?? null,
      createdAt: now,
      updatedAt: now,
      inspections: [],
    };

    await this.db.transaction('rw', [this.db.items, this.db.jobs, this.db.syncQueue], async () => {
      await this.db.items.put(item);
      await this.db.jobs.update(jobId, {
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
      });
      await this.db.syncQueue.put(
        buildSyncItem<CreateItemSyncPayload>(jobId, 'CREATE_ITEM', {
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          weightKg: item.weightKg ?? null,
          bulkyItemType: item.bulkyItemType ?? null,
        })
      );
    });

    return item;
  }

  async updateItemOffline(
    jobId: string,
    itemId: string,
    updates: {
      name?: string;
      quantity?: number;
      weightKg?: number | null;
      reconciliationStatus?: ItemReconciliationStatus;
      bulkyItemType?: string | null;
    }
  ): Promise<ItemModel> {
    const now = new Date().toISOString();
    return this.db.transaction('rw', [this.db.items, this.db.jobs, this.db.syncQueue], async () => {
      const existing = await this.db.items.get(itemId);
      if (!existing) throw new Error(`Item ${itemId} not found`);

      const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
      const nextQuantity = updates.quantity !== undefined ? Number(updates.quantity) : existing.quantity;
      if (!nextName) throw new Error('Tên đồ đạc không được để trống');
      if (!Number.isInteger(nextQuantity) || nextQuantity < 0) {
        throw new Error('Số lượng phải là số nguyên không âm');
      }
      if (nextQuantity === 0 && existing.source !== ItemSource.BOOKING) {
        throw new Error('Số lượng phải là số nguyên lớn hơn 0');
      }

      const nextWeightKg =
        updates.weightKg !== undefined ? updates.weightKg : (existing.weightKg ?? null);
      const nextBulkyType =
        updates.bulkyItemType !== undefined
          ? updates.bulkyItemType
          : (existing.bulkyItemType ?? null);

      let nextStatus = updates.reconciliationStatus ?? existing.reconciliationStatus;
      if (updates.reconciliationStatus === undefined && existing.source === ItemSource.BOOKING) {
        const declared = existing.declaredQuantity ?? existing.quantity;
        if (nextQuantity === 0) {
          nextStatus = ItemReconciliationStatus.MISSING;
        } else if (nextQuantity !== declared) {
          nextStatus = ItemReconciliationStatus.ADJUSTED;
        } else {
          nextStatus = ItemReconciliationStatus.MATCHED;
        }
      }

      const updated: ItemModel = {
        ...existing,
        name: nextName,
        quantity: nextQuantity,
        weightKg: nextWeightKg,
        bulkyItemType: nextBulkyType,
        reconciliationStatus: nextStatus,
        updatedAt: now,
      };
      await this.db.items.put(updated);
      await this.db.jobs.update(jobId, {
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
      });
      await this.db.syncQueue.put(
        buildSyncItem<UpdateItemSyncPayload>(jobId, 'UPDATE_ITEM', {
          itemId,
          name: nextName,
          quantity: nextQuantity,
          weightKg: nextWeightKg,
          reconciliationStatus: nextStatus,
          bulkyItemType: nextBulkyType,
        })
      );
      return updated;
    });
  }

  async deleteItemOffline(jobId: string, itemId: string): Promise<void> {
    const existing = await this.db.items.get(itemId);
    if (existing?.source === ItemSource.BOOKING) {
      await this.updateItemOffline(jobId, itemId, {
        quantity: 0,
        reconciliationStatus: ItemReconciliationStatus.MISSING,
      });
      return;
    }

    const now = new Date().toISOString();
    await this.db.transaction(
      'rw',
      [this.db.items, this.db.inspections, this.db.evidences, this.db.jobs, this.db.syncQueue],
      async () => {
        await this.db.items.delete(itemId);
        await this.db.inspections.where('itemId').equals(itemId).delete();
        await this.db.evidences.where('itemId').equals(itemId).modify({ itemId: null });
        await this.db.jobs.update(jobId, {
          localSyncStatus: SyncStatus.PENDING_SYNC,
          localUpdatedAt: now,
        });
        await this.db.syncQueue.put(
          buildSyncItem<DeleteItemSyncPayload>(jobId, 'DELETE_ITEM', { itemId })
        );
      }
    );
  }

  async inspectItemOffline(
    jobId: string,
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition,
    note?: string,
    staffId?: string
  ): Promise<ItemInspectionModel> {
    const now = new Date().toISOString();
    return this.db.transaction(
      'rw',
      [this.db.items, this.db.inspections, this.db.jobs, this.db.syncQueue],
      async () => {
        const item = await this.db.items.get(itemId);
        if (!item) throw new Error(`Item ${itemId} not found`);

        const existing = await this.db.inspections
          .where('[itemId+checkpoint]')
          .equals([itemId, checkpoint])
          .first();

        const record: ItemInspectionModel = {
          id: existing?.id ?? generateId(),
          itemId,
          inspectedByStaffId: staffId ?? existing?.inspectedByStaffId ?? null,
          checkpoint,
          quantity: item.quantity,
          condition,
          note: note?.trim() ? note.trim() : null,
          inspectedAt: now,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };

        await this.db.inspections.put(record);
        await this.db.jobs.update(jobId, {
          localSyncStatus: SyncStatus.PENDING_SYNC,
          localUpdatedAt: now,
        });
        await this.db.syncQueue.put(
          buildSyncItem<InspectItemSyncPayload>(jobId, 'INSPECT_ITEM', {
            itemId,
            checkpoint,
            quantity: record.quantity,
            condition,
            note: record.note ?? undefined,
            inspectedAt: now,
            expectedUpdatedAt: existing?.updatedAt ?? null,
          })
        );
        return record;
      }
    );
  }

  async attachEvidenceOffline(params: {
    jobId: string;
    itemId?: string | null;
    staffId?: string;
    type: EvidenceType;
    data: Blob | string;
    mimeType: string;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<LocalEvidenceRecord> {
    const now = new Date().toISOString();
    const evidenceId = generateId();
    const ext = params.mimeType === 'image/png' ? 'png' : params.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const localFileKey = `evidences/${params.jobId}/${evidenceId}.${ext}`;

    const stored = await this.media.saveLocalMedia(localFileKey, params.data, params.mimeType);

    const record: LocalEvidenceRecord = {
      id: evidenceId,
      jobId: params.jobId,
      itemId: params.itemId ?? null,
      capturedByStaffId: params.staffId ?? null,
      type: params.type,
      storageKey: '',
      mimeType: params.mimeType,
      fileSize: stored.fileSize,
      capturedAt: now,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
      reviewStatus: EvidenceReviewStatus.PENDING,
      reviewNote: null,
      reviewedByCoordinatorId: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
      isUploaded: false,
      localUri: stored.uri,
      localFileKey,
      localSyncStatus: SyncStatus.PENDING_SYNC,
    };

    await this.db.transaction('rw', [this.db.evidences, this.db.jobs, this.db.syncQueue], async () => {
      await this.db.evidences.put(record);
      await this.db.jobs.update(params.jobId, {
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
      });
      await this.db.syncQueue.put(
        buildSyncItem<AttachEvidenceSyncPayload>(params.jobId, 'ATTACH_EVIDENCE', {
          id: evidenceId,
          itemId: params.itemId ?? null,
          type: params.type,
          localFileKey,
          mimeType: params.mimeType,
          fileSize: stored.fileSize,
          capturedAt: now,
          latitude: params.latitude ?? null,
          longitude: params.longitude ?? null,
        })
      );
    });

    return record;
  }

  async deleteLocalEvidence(
    jobId: string,
    evidenceId: string,
    options?: { allowSynced?: boolean }
  ): Promise<void> {
    const record = await this.db.evidences.get(evidenceId);
    if (!record || record.jobId !== jobId) {
      return;
    }
    if (!options?.allowSynced && (record.isUploaded || record.localSyncStatus === SyncStatus.SYNCED)) {
      throw new Error('Ảnh đã đồng bộ lên máy chủ cần xóa trực tuyến.');
    }

    await this.db.transaction('rw', [this.db.evidences, this.db.syncQueue], async () => {
      await this.db.evidences.delete(evidenceId);
      const pendingAttachOps = await this.db.syncQueue
        .where('jobId')
        .equals(jobId)
        .filter(
          (op) =>
            op.type === 'ATTACH_EVIDENCE' &&
            (op.payload as AttachEvidenceSyncPayload | undefined)?.id === evidenceId
        )
        .toArray();
      for (const op of pendingAttachOps) {
        await this.db.syncQueue.delete(op.operationId);
      }
    });

    if (record.localFileKey) {
      await this.media.deleteLocalMedia(record.localFileKey).catch(() => undefined);
    }
  }

  async completeJobOffline(
    jobId: string,
    input: {
      confirmedByName: string;
      signerName?: string;
      note?: string;
      signatureDataUrl?: string;
      dropoffPresence?: EndpointPresence;
    }
  ): Promise<{
    job: LocalJobRecord;
    receipt: LocalCompletionReceiptRecord;
    signature: LocalSignatureRecord | null;
  }> {
    const confirmedByName = input.confirmedByName.trim();
    const signerName = (input.signerName || '').trim();
    const isUnattendedDropoff = input.dropoffPresence === EndpointPresence.UNATTENDED;
    if (confirmedByName.length < 2) {
      throw new Error('Tên nhân viên bàn giao phải có ít nhất 2 ký tự');
    }
    if (!isUnattendedDropoff && signerName.length < 2) {
      throw new Error('Họ tên sinh viên ký nhận phải có ít nhất 2 ký tự');
    }
    if (!isUnattendedDropoff && !input.signatureDataUrl) {
      throw new Error('Vui lòng thu thập chữ ký điện tử trước khi hoàn tất');
    }

    const now = new Date().toISOString();
    const receiptId = generateId();
    let signatureId: string | null = null;
    let signatureLocalKey: string | undefined;
    let storedSigUri: string | undefined;

    if (input.signatureDataUrl) {
      signatureId = generateId();
      signatureLocalKey = `signatures/${jobId}/${signatureId}.png`;
      const storedSig = await this.media.saveLocalMedia(
        signatureLocalKey,
        input.signatureDataUrl,
        'image/png'
      );
      storedSigUri = storedSig.uri;
    }

    return this.db.transaction(
      'rw',
      [this.db.jobs, this.db.completionReceipts, this.db.signatures, this.db.syncQueue],
      async () => {
        const job = await this.db.jobs.get(jobId);
        if (!job) throw new Error(`Job ${jobId} not found locally`);

        // Advance intermediate linear states if user jumped directly from FieldExecutionPage
        const linearChain: JobStatus[] = [
          JobStatus.IN_PROGRESS,
          JobStatus.PICKUP_COMPLETED,
          JobStatus.IN_TRANSIT,
          JobStatus.DELIVERY_INSPECTION,
        ];
        const currentIdx = linearChain.indexOf(job.status);
        if (job.status !== JobStatus.DELIVERY_INSPECTION && currentIdx >= 0) {
          for (let i = currentIdx + 1; i < linearChain.length; i += 1) {
            await this.db.syncQueue.put(
              buildSyncItem<UpdateJobStatusSyncPayload>(jobId, 'UPDATE_JOB_STATUS', {
                status: linearChain[i],
              })
            );
          }
        }

        const signature: LocalSignatureRecord | null =
          signatureId && signatureLocalKey && storedSigUri
            ? {
                id: signatureId,
                receiptId,
                signerName: signerName || 'Đại diện/Khách hàng',
                storageKey: '',
                mimeType: 'image/png',
                signedAt: now,
                createdAt: now,
                updatedAt: now,
                isUploaded: false,
                localUri: storedSigUri,
                localFileKey: signatureLocalKey,
                localSyncStatus: SyncStatus.PENDING_SYNC,
              }
            : null;

        const receipt: LocalCompletionReceiptRecord = {
          id: receiptId,
          jobId,
          confirmedByName,
          confirmedAt: now,
          note: input.note?.trim() || null,
          createdAt: now,
          updatedAt: now,
          signature,
          localSyncStatus: SyncStatus.PENDING_SYNC,
        };

        const expectedVersion =
          job.status === JobStatus.DELIVERY_INSPECTION ? job.version : undefined;
        const updatedJob: LocalJobRecord = {
          ...job,
          status: JobStatus.COMPLETED,
          version: job.version + 1,
          deliveryAt: now,
          completionReceipt: receipt,
          localSyncStatus: SyncStatus.PENDING_SYNC,
          localUpdatedAt: now,
          updatedAt: now,
        };

        await this.db.completionReceipts.put(receipt);
        if (signature) {
          await this.db.signatures.put(signature);
        }
        await this.db.jobs.put(updatedJob);
        await this.db.syncQueue.put(
          buildSyncItem<CompleteJobSyncPayload>(jobId, 'COMPLETE_JOB', {
            confirmedByName,
            ...(signerName ? { signerName } : {}),
            confirmedAt: now,
            note: receipt.note ?? undefined,
            ...(signatureLocalKey ? { signatureLocalKey } : {}),
            expectedVersion,
          })
        );

        return { job: updatedJob, receipt, signature };
      }
    );
  }

  async getConflictOperations(jobId: string): Promise<SyncQueueItem[]> {
    return this.db.syncQueue
      .where('jobId')
      .equals(jobId)
      .filter((op) => op.status === SyncStatus.CONFLICT)
      .toArray();
  }

  async resolveInspectionConflictKeepServer(
    jobId: string,
    operationId: string,
    serverJob?: JobModel
  ): Promise<void> {
    await this.db.transaction('rw', [this.db.syncQueue, this.db.jobs], async () => {
      await this.db.syncQueue.delete(operationId);
      const remaining = await this.db.syncQueue.where('jobId').equals(jobId).toArray();
      const hasConflict = remaining.some((o) => o.status === SyncStatus.CONFLICT);
      const hasPending = remaining.some(
        (o) => o.status === SyncStatus.PENDING_SYNC || o.status === SyncStatus.PENDING_RETRY
      );
      await this.db.jobs.update(jobId, {
        localSyncStatus: hasConflict
          ? SyncStatus.CONFLICT
          : hasPending
            ? SyncStatus.PENDING_SYNC
            : SyncStatus.SYNCED,
        localUpdatedAt: new Date().toISOString(),
      });
    });
    if (serverJob) {
      await this.seedOrMergeServerJobs([serverJob]);
    }
  }

  async resolveInspectionConflictOverwrite(jobId: string, operationId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.transaction('rw', [this.db.syncQueue, this.db.jobs], async () => {
      const op = await this.db.syncQueue.get(operationId);
      if (!op) {
        throw new Error('Không tìm thấy thao tác xung đột trong hàng đợi.');
      }
      if (op.type !== 'INSPECT_ITEM') {
        throw new Error('Chỉ hỗ trợ ghi đè cho thao tác kiểm định đồ đạc.');
      }
      const payload = op.payload as InspectItemSyncPayload;
      await this.db.syncQueue.put({
        ...op,
        payload: {
          ...payload,
          forceOverwrite: true,
        },
        status: SyncStatus.PENDING_SYNC,
        retryCount: 0,
        errorMessage: undefined,
        updatedAt: now,
      });
      await this.db.jobs.update(jobId, {
        localSyncStatus: SyncStatus.PENDING_SYNC,
        localUpdatedAt: now,
      });
    });
  }
}

export const fieldExecutionService = new FieldExecutionService();
