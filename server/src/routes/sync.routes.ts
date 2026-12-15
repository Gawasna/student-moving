import { Router, Response } from 'express';
import {
  ApiResponse,
  AttachEvidenceSyncPayload,
  CheckInSyncPayload,
  CompleteJobSyncPayload,
  CreateItemSyncPayload,
  DeleteItemSyncPayload,
  InspectItemSyncPayload,
  SyncBatchRequest,
  SyncBatchResponse,
  SyncErrorCode,
  SyncOperationResult,
  UpdateItemSyncPayload,
  UpdateJobStatusSyncPayload,
} from '@student-moving/shared';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { classifyError } from '../utils/error-classifier';
import { createLogger } from '../utils/logger';

const syncLogger = createLogger('OfflineSync');
import {
  JobMutationError,
  attachJobEvidence,
  checkInJob,
  completeJobAtomic,
  createJobItem,
  deleteJobItem,
  updateJobItem,
  updateJobStatus,
  upsertItemInspection,
} from '../services/job-mutation.service';

export const syncRouter = Router();

syncRouter.use(authenticateToken);
syncRouter.use(requireRoles('staff', 'coordinator'));

function toSyncErrorCode(code: string): SyncErrorCode {
  if (
    code === 'OCC_CONFLICT' ||
    code === 'INVALID_TRANSITION' ||
    code === 'UNRESOLVED_PRICE_ADJUSTMENTS' ||
    code === 'VALIDATION_ERROR' ||
    code === 'NOT_FOUND' ||
    code === 'FORBIDDEN'
  ) {
    return code;
  }
  return 'SERVER_ERROR';
}

// POST /api/sync
syncRouter.post('/', async (req: AuthenticatedRequest, res: Response<ApiResponse<SyncBatchResponse>>) => {
  const body = (req.body || {}) as SyncBatchRequest;
  const operations = Array.isArray(body.operations) ? body.operations : [];
  const actor = req.user!;

  const results: SyncOperationResult[] = [];
  const failedStatusJobIds = new Set<string>();

  for (const op of operations) {
    const isStatusOp =
      op.type === 'CHECK_IN' || op.type === 'UPDATE_JOB_STATUS' || op.type === 'COMPLETE_JOB';
    if (isStatusOp && failedStatusJobIds.has(op.jobId)) {
      results.push({
        operationId: op.operationId,
        success: false,
        error: 'Chuyển trạng thái trước đó của công việc này chưa thành công, tạm hoãn bước tiếp theo.',
        errorCode: 'INVALID_TRANSITION',
        conflict: false,
        processedAt: new Date().toISOString(),
      });
      continue;
    }

    try {
      switch (op.type) {
        case 'CHECK_IN': {
          const payload = (op.payload || {}) as CheckInSyncPayload;
          await checkInJob(
            op.jobId,
            actor,
            { pickupCheckinAt: payload.pickupCheckinAt },
            { idempotentSync: true }
          );
          break;
        }
        case 'UPDATE_JOB_STATUS': {
          const payload = (op.payload || {}) as UpdateJobStatusSyncPayload;
          await updateJobStatus(
            op.jobId,
            actor,
            {
              status: payload.status,
              abandonedReason: payload.abandonedReason,
              expectedVersion: payload.expectedVersion,
            },
            { idempotentSync: true }
          );
          break;
        }
        case 'CREATE_ITEM': {
          const payload = (op.payload || {}) as CreateItemSyncPayload;
          await createJobItem(op.jobId, actor, {
            id: payload.id,
            name: payload.name,
            quantity: payload.quantity,
            weightKg: payload.weightKg,
            bulkyItemType: payload.bulkyItemType,
          });
          break;
        }
        case 'UPDATE_ITEM': {
          const payload = (op.payload || {}) as UpdateItemSyncPayload;
          await updateJobItem(payload.itemId, actor, {
            name: payload.name,
            quantity: payload.quantity,
            weightKg: payload.weightKg,
            reconciliationStatus: payload.reconciliationStatus,
            bulkyItemType: payload.bulkyItemType,
          });
          break;
        }
        case 'DELETE_ITEM': {
          const payload = (op.payload || {}) as DeleteItemSyncPayload;
          await deleteJobItem(payload.itemId, actor, { idempotent: true });
          break;
        }
        case 'INSPECT_ITEM': {
          const payload = (op.payload || {}) as InspectItemSyncPayload;
          await upsertItemInspection(
            payload.itemId,
            actor,
            {
              checkpoint: payload.checkpoint,
              quantity: payload.quantity,
              condition: payload.condition,
              note: payload.note,
              inspectedAt: payload.inspectedAt,
              expectedUpdatedAt: payload.expectedUpdatedAt,
              forceOverwrite: payload.forceOverwrite,
            },
            op.jobId
          );
          break;
        }
        case 'ATTACH_EVIDENCE': {
          const payload = (op.payload || {}) as AttachEvidenceSyncPayload;
          if (!payload.storageKey) {
            throw new JobMutationError(
              400,
              'VALIDATION_ERROR',
              'Evidence storageKey missing; file pre-upload required before sync'
            );
          }
          await attachJobEvidence(op.jobId, actor, {
            id: payload.id,
            itemId: payload.itemId,
            type: payload.type,
            storageKey: payload.storageKey,
            mimeType: payload.mimeType,
            fileSize: payload.fileSize,
            capturedAt: payload.capturedAt,
            latitude: payload.latitude,
            longitude: payload.longitude,
          });
          break;
        }
        case 'COMPLETE_JOB': {
          const payload = (op.payload || {}) as CompleteJobSyncPayload;
          await completeJobAtomic(
            op.jobId,
            actor,
            {
              confirmedByName: payload.confirmedByName,
              signerName: payload.signerName,
              confirmedAt: payload.confirmedAt,
              note: payload.note,
              signatureStorageKey: payload.signatureStorageKey,
              signatureBase64: payload.signatureBase64,
              expectedVersion: payload.expectedVersion,
            },
            { idempotentReplay: true }
          );
          break;
        }
        default: {
          throw new JobMutationError(400, 'VALIDATION_ERROR', `Unsupported sync operation: ${String(op.type)}`);
        }
      }

      results.push({
        operationId: op.operationId,
        success: true,
        processedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (isStatusOp) {
        failedStatusJobIds.add(op.jobId);
      }
      if (err instanceof JobMutationError) {
        const errorCode = toSyncErrorCode(err.code);
        results.push({
          operationId: op.operationId,
          success: false,
          error: err.message,
          errorCode,
          conflict: err.conflict || errorCode === 'OCC_CONFLICT',
          processedAt: new Date().toISOString(),
        });
      } else {
        const classified = classifyError(err);
        syncLogger.error(
          'Sync operation failed',
          { operationId: op.operationId, type: op.type, jobId: op.jobId, code: classified.code, detail: classified.message },
          classified.shortStack
        );
        results.push({
          operationId: op.operationId,
          success: false,
          error: classified.message,
          errorCode: 'SERVER_ERROR',
          processedAt: new Date().toISOString(),
        });
      }
    }
  }

  const applied = results.filter((r) => r.success).length;
  const conflicts = results.filter((r) => !r.success && r.conflict).length;
  const failed = results.length - applied - conflicts;
  syncLogger.info('Batch processed', {
    actorId: actor.id,
    total: operations.length,
    applied,
    conflicts,
    failed,
  });

  res.json({
    success: true,
    data: {
      results,
      syncedAt: new Date().toISOString(),
    },
  });
});
