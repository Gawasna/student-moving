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

  for (const op of operations) {
    try {
      switch (op.type) {
        case 'CHECK_IN': {
          const payload = (op.payload || {}) as CheckInSyncPayload;
          await checkInJob(op.jobId, actor, { pickupCheckinAt: payload.pickupCheckinAt });
          break;
        }
        case 'UPDATE_JOB_STATUS': {
          const payload = (op.payload || {}) as UpdateJobStatusSyncPayload;
          await updateJobStatus(op.jobId, actor, {
            status: payload.status,
            abandonedReason: payload.abandonedReason,
            expectedVersion: payload.expectedVersion,
          });
          break;
        }
        case 'CREATE_ITEM': {
          const payload = (op.payload || {}) as CreateItemSyncPayload;
          await createJobItem(op.jobId, actor, {
            id: payload.id,
            name: payload.name,
            quantity: payload.quantity,
          });
          break;
        }
        case 'UPDATE_ITEM': {
          const payload = (op.payload || {}) as UpdateItemSyncPayload;
          await updateJobItem(payload.itemId, actor, {
            name: payload.name,
            quantity: payload.quantity,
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
        results.push({
          operationId: op.operationId,
          success: false,
          error: (err as Error).message,
          errorCode: 'SERVER_ERROR',
          processedAt: new Date().toISOString(),
        });
      }
    }
  }

  res.json({
    success: true,
    data: {
      results,
      syncedAt: new Date().toISOString(),
    },
  });
});
