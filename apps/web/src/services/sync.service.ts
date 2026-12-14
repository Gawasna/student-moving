import {
  AttachEvidenceSyncPayload,
  CompleteJobSyncPayload,
  FileUploadResponse,
  JobStatus,
  SyncBatchResponse,
  SyncQueueItem,
  SyncStatus,
  getPendingSyncItems,
  markItemSyncing,
  reconcileLocalQueue,
} from '@student-moving/shared';
import { localDb, StudentMovingLocalDatabase } from './db';
import { authFetch } from './http';
import { MediaStorageService, mediaStorageService } from './media-storage.service';

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
}

export class SyncService {
  private readonly db: StudentMovingLocalDatabase;
  private readonly media: MediaStorageService;
  private readonly fetcher: typeof fetch;
  private readonly clientId: string;

  constructor(deps?: {
    db?: StudentMovingLocalDatabase;
    media?: MediaStorageService;
    fetcher?: typeof fetch;
    clientId?: string;
  }) {
    this.db = deps?.db ?? localDb;
    this.media = deps?.media ?? mediaStorageService;
    this.fetcher =
      deps?.fetcher ??
      ((input: RequestInfo | URL, init?: RequestInit) =>
        authFetch(input, { actor: 'staff', init }));
    this.clientId = deps?.clientId ?? 'web-pwa-client';
  }

  private async uploadLocalFile(
    localKey: string,
    jobId: string,
    category: 'evidence' | 'signature',
    token: string
  ): Promise<FileUploadResponse> {
    const { blob, mimeType } = await this.media.readLocalMedia(localKey);
    const form = new FormData();
    form.append('jobId', jobId);
    form.append('category', category);
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    form.append('file', blob, `${category}.${ext}`);

    const res = await this.fetcher('/api/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`File upload failed (${res.status}): ${text}`);
    }

    const json = (await res.json()) as { success: boolean; data?: FileUploadResponse; error?: { message: string } };
    if (!json.success || !json.data) {
      throw new Error(json.error?.message || 'File upload failed');
    }
    return json.data;
  }

  private async preUploadMediaForOperations(
    pending: SyncQueueItem[],
    token: string
  ): Promise<{ readyOps: SyncQueueItem[]; preUploadFailedIds: Map<string, string> }> {
    const readyOps: SyncQueueItem[] = [];
    const preUploadFailedIds = new Map<string, string>();

    for (const op of pending) {
      if (op.type === 'ATTACH_EVIDENCE') {
        const payload = op.payload as AttachEvidenceSyncPayload;
        if (!payload.storageKey && payload.localFileKey) {
          try {
            const uploaded = await this.uploadLocalFile(payload.localFileKey, op.jobId, 'evidence', token);
            const updatedPayload: AttachEvidenceSyncPayload = {
              ...payload,
              storageKey: uploaded.storageKey,
              mimeType: uploaded.mimeType,
              fileSize: uploaded.fileSize,
            };
            const updatedOp: SyncQueueItem<AttachEvidenceSyncPayload> = {
              ...op,
              payload: updatedPayload,
              updatedAt: new Date().toISOString(),
            };
            await this.db.syncQueue.put(updatedOp);
            await this.db.evidences.update(payload.id, {
              storageKey: uploaded.storageKey,
              isUploaded: true,
            });
            readyOps.push(updatedOp);
          } catch (err) {
            preUploadFailedIds.set(
              op.operationId,
              err instanceof Error ? err.message : 'Evidence pre-upload failed'
            );
          }
          continue;
        }
      }

      if (op.type === 'COMPLETE_JOB') {
        const payload = op.payload as CompleteJobSyncPayload;
        if (!payload.signatureStorageKey && payload.signatureLocalKey) {
          try {
            const uploaded = await this.uploadLocalFile(
              payload.signatureLocalKey,
              op.jobId,
              'signature',
              token
            );
            const updatedPayload: CompleteJobSyncPayload = {
              ...payload,
              signatureStorageKey: uploaded.storageKey,
            };
            const updatedOp: SyncQueueItem<CompleteJobSyncPayload> = {
              ...op,
              payload: updatedPayload,
              updatedAt: new Date().toISOString(),
            };
            await this.db.syncQueue.put(updatedOp);
            const sigRecord = await this.db.signatures
              .where('localFileKey')
              .equals(payload.signatureLocalKey)
              .first()
              .catch(() => undefined);
            if (sigRecord) {
              await this.db.signatures.update(sigRecord.id, {
                storageKey: uploaded.storageKey,
                isUploaded: true,
              });
            }
            readyOps.push(updatedOp);
          } catch (err) {
            preUploadFailedIds.set(
              op.operationId,
              err instanceof Error ? err.message : 'Signature pre-upload failed'
            );
          }
          continue;
        }
      }

      readyOps.push(op);
    }

    return { readyOps, preUploadFailedIds };
  }

  async runSync(token: string): Promise<SyncRunResult> {
    const allItems = await this.db.syncQueue.orderBy('createdAt').toArray();
    const pending = getPendingSyncItems(allItems);
    if (pending.length === 0) {
      return { syncedCount: 0, failedCount: 0, conflictCount: 0 };
    }

    const syncingIds = new Set(pending.map((p) => p.operationId));
    await this.db.syncQueue.bulkPut(pending.map((item) => markItemSyncing(item)));

    const { readyOps, preUploadFailedIds } = await this.preUploadMediaForOperations(pending, token);

    let batchResponse: SyncBatchResponse = {
      results: [],
      syncedAt: new Date().toISOString(),
    };

    if (readyOps.length > 0) {
      try {
        const res = await this.fetcher('/api/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clientId: this.clientId,
            operations: readyOps,
          }),
        });

        if (!res.ok) {
          throw new Error(`Sync HTTP ${res.status}`);
        }
        const json = (await res.json()) as { success: boolean; data?: SyncBatchResponse };
        if (!json.success || !json.data) {
          throw new Error('Invalid sync response from server');
        }
        batchResponse = json.data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Network error during sync';
        batchResponse = {
          syncedAt: new Date().toISOString(),
          results: readyOps.map((op) => ({
            operationId: op.operationId,
            success: false,
            error: message,
            errorCode: 'SERVER_ERROR',
            processedAt: new Date().toISOString(),
          })),
        };
      }
    }

    for (const [opId, errorMsg] of preUploadFailedIds.entries()) {
      batchResponse.results.push({
        operationId: opId,
        success: false,
        error: errorMsg,
        errorCode: 'SERVER_ERROR',
        processedAt: new Date().toISOString(),
      });
    }

    const latestQueue = await this.db.syncQueue.orderBy('createdAt').toArray();
    let reconciled = reconcileLocalQueue(latestQueue, batchResponse);

    // Roll back optimistic COMPLETE_JOB when blocked by unresolved PriceAdjustments
    const blockedCompleteResults = batchResponse.results.filter(
      (r) => !r.success && r.errorCode === 'UNRESOLVED_PRICE_ADJUSTMENTS'
    );
    const blockedOpIds = new Set(blockedCompleteResults.map((r) => r.operationId));
    const rolledBackJobIds = new Set<string>();
    if (blockedOpIds.size > 0) {
      for (const op of reconciled) {
        if (blockedOpIds.has(op.operationId) && op.type === 'COMPLETE_JOB') {
          rolledBackJobIds.add(op.jobId);
          await this.db.syncQueue.delete(op.operationId);
        }
      }
      reconciled = reconciled.filter((op) => !(blockedOpIds.has(op.operationId) && op.type === 'COMPLETE_JOB'));
    }

    await this.db.syncQueue.bulkPut(reconciled);

    // Update local job sync status based on remaining unsynced operations
    const touchedJobIds = new Set(
      reconciled.filter((item) => syncingIds.has(item.operationId)).map((item) => item.jobId)
    );
    for (const jid of rolledBackJobIds) {
      touchedJobIds.add(jid);
      const localJob = await this.db.jobs.get(jid);
      if (localJob && localJob.status === JobStatus.COMPLETED) {
        await this.db.jobs.update(jid, {
          status: JobStatus.DELIVERY_INSPECTION,
          version: Math.max(1, localJob.version - 1),
          deliveryAt: null,
          completionReceipt: null,
        });
      }
    }
    for (const jobId of touchedJobIds) {
      const jobOps = reconciled.filter((item) => item.jobId === jobId);
      const hasConflict = jobOps.some((o) => o.status === SyncStatus.CONFLICT);
      const hasFailed = jobOps.some((o) => o.status === SyncStatus.FAILED);
      const hasPending = jobOps.some(
        (o) => o.status === SyncStatus.PENDING_SYNC || o.status === SyncStatus.PENDING_RETRY
      );
      const nextStatus = hasConflict
        ? SyncStatus.CONFLICT
        : hasFailed
          ? SyncStatus.FAILED
          : hasPending
            ? SyncStatus.PENDING_SYNC
            : SyncStatus.SYNCED;
      await this.db.jobs.update(jobId, { localSyncStatus: nextStatus });
    }

    const touchedResults = reconciled.filter((item) => syncingIds.has(item.operationId));
    return {
      syncedCount: touchedResults.filter((i) => i.status === SyncStatus.SYNCED).length,
      failedCount: touchedResults.filter(
        (i) => i.status === SyncStatus.FAILED || i.status === SyncStatus.PENDING_RETRY
      ).length,
      conflictCount: touchedResults.filter((i) => i.status === SyncStatus.CONFLICT).length,
    };
  }
}

export const syncService = new SyncService();
