import { Router, Response } from 'express';
import {
  ApiResponse,
  CompleteJobResponse,
  CoordinatorNotifyDelayRequest,
  CoordinatorResolveAdjustmentRequest,
  CreatePriceAdjustmentRequest,
  EvidenceModel,
  ItemInspectionModel,
  ItemModel,
  JobAdjustmentsResponse,
  JobDisputeModel,
  JobIncidentModel,
  JobModel,
  JobStatus,
  ReviewEvidenceRequest,
  ReviewEvidenceResponse,
  StaffCandidateDto,
  StaffConfirmAdjustmentOnDeviceRequest,
  StaffDelayExplanationRequest,
  SuggestedBulkyAdjustment,
  UpdateJobEtaRequest,
  UpdateJobEtaResponse,
  UpdatePriceAdjustmentRequest,
} from '@student-moving/shared';
import {
  coordinatorResolveAdjustment,
  createJobPriceAdjustment,
  getJobAdjustments,
  staffConfirmAdjustmentOnDevice,
  suggestJobPriceAdjustments,
  updateJobPriceAdjustment,
} from '../services/price-adjustment.service';
import {
  createJobDispute,
  finalizeDisputedJob,
  listJobDisputes,
  resolveJobDispute,
} from '../services/dispute.service';
import { prisma } from '../db/prisma';
import {
  notifyCustomerAboutDelay,
  submitStaffDelayExplanation,
  updateJobEtaFromGps,
} from '../services/eta-sla.service';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { logClassifiedError, sendRouteError } from '../middlewares/errorHandler';
import {
  JOB_FULL_INCLUDE,
  JobMutationError,
  assertJobOwnership,
  assignJobStaff,
  attachJobEvidence,
  checkInJob,
  closeJobByCoordinator,
  completeJobAtomic,
  confirmJobByCustomer,
  createJobItem,
  deleteJobEvidence,
  listDispatchStaffCandidates,
  listJobIncidents,
  mapJobToModel,
  reopenJobByCoordinator,
  reportJobIncident,
  reviewJobEvidence,
  updateJobStatus,
  upsertItemInspection,
} from '../services/job-mutation.service';

export const jobRouter = Router();

jobRouter.use(authenticateToken);

function handleJobError(res: Response, error: unknown, fallbackCode: string): void {
  if (error instanceof JobMutationError) {
    logClassifiedError(res.req, res, error, error.statusCode);
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  sendRouteError(res.req, res, error, fallbackCode);
}

// GET /api/jobs
jobRouter.get(
  '/',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobModel[]>>) => {
    try {
      const requestedStaffId = req.query.staffId as string | undefined;
      const whereClause =
        req.user!.role === 'staff'
          ? { assignments: { some: { staffId: req.user!.id } } }
          : requestedStaffId
            ? { assignments: { some: { staffId: requestedStaffId } } }
            : undefined;

      const jobs = await prisma.job.findMany({
        where: whereClause,
        include: JOB_FULL_INCLUDE,
        orderBy: { scheduledAt: 'asc' },
      });

      res.json({ success: true, data: jobs.map(mapJobToModel) });
    } catch (error) {
      handleJobError(res, error, 'FETCH_JOBS_FAILED');
    }
  }
);

// GET /api/jobs/staff-candidates
jobRouter.get(
  '/staff-candidates',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<StaffCandidateDto[]>>) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const candidates = await listDispatchStaffCandidates(search);
      res.json({ success: true, data: candidates });
    } catch (error) {
      handleJobError(res, error, 'FETCH_STAFF_CANDIDATES_FAILED');
    }
  }
);

// GET /api/jobs/:id
jobRouter.get(
  '/:id',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobModel>>) => {
    try {
      const job = await prisma.job.findUnique({
        where: { id: req.params.id },
        include: JOB_FULL_INCLUDE,
      });

      if (!job) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: `Job ${req.params.id} not found` },
        });
        return;
      }

      assertJobOwnership(job, req.user!);
      res.json({ success: true, data: mapJobToModel(job) });
    } catch (error) {
      handleJobError(res, error, 'FETCH_JOB_FAILED');
    }
  }
);

// POST /api/jobs/:id/check-in
jobRouter.post(
  '/:id/check-in',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ checkedInAt: string; version: number }>>) => {
    try {
      const data = await checkInJob(req.params.id, req.user!, req.body);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'CHECKIN_FAILED');
    }
  }
);

// PATCH /api/jobs/:id/status
jobRouter.patch(
  '/:id/status',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
    try {
      const data = await updateJobStatus(req.params.id, req.user!, req.body);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'STATUS_UPDATE_FAILED');
    }
  }
);

// PATCH /api/jobs/:id/assign
jobRouter.patch(
  '/:id/assign',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ assignedStaffId: string; version: number }>>) => {
    try {
      const data = await assignJobStaff(req.params.id, req.body, req.user!.id);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'ASSIGN_STAFF_FAILED');
    }
  }
);

// POST /api/jobs/:id/items
jobRouter.post(
  '/:id/items',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ItemModel>>) => {
    try {
      const item = await createJobItem(req.params.id, req.user!, req.body);
      res.status(201).json({ success: true, data: item });
    } catch (error) {
      handleJobError(res, error, 'CREATE_ITEM_FAILED');
    }
  }
);

// POST /api/jobs/:id/inspections
jobRouter.post(
  '/:id/inspections',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ItemInspectionModel>>) => {
    try {
      const { itemId, ...rest } = req.body;
      if (!itemId) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'itemId is required' },
        });
        return;
      }
      const inspection = await upsertItemInspection(itemId, req.user!, rest, req.params.id);
      res.status(201).json({ success: true, data: inspection });
    } catch (error) {
      handleJobError(res, error, 'CREATE_INSPECTION_FAILED');
    }
  }
);

// POST /api/jobs/:id/evidences
jobRouter.post(
  '/:id/evidences',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<EvidenceModel>>) => {
    try {
      const evidence = await attachJobEvidence(req.params.id, req.user!, req.body);
      res.status(201).json({ success: true, data: evidence });
    } catch (error) {
      handleJobError(res, error, 'ATTACH_EVIDENCE_FAILED');
    }
  }
);

// PATCH /api/jobs/:id/evidences/:evidenceId/review
jobRouter.patch(
  '/:id/evidences/:evidenceId/review',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ReviewEvidenceResponse>>) => {
    try {
      const evidence = await reviewJobEvidence(
        req.params.id,
        req.params.evidenceId,
        req.user!,
        (req.body || {}) as ReviewEvidenceRequest
      );
      res.json({ success: true, data: { evidence } });
    } catch (error) {
      handleJobError(res, error, 'REVIEW_EVIDENCE_FAILED');
    }
  }
);

// DELETE /api/jobs/:id/evidences/:evidenceId
jobRouter.delete(
  '/:id/evidences/:evidenceId',
  requireRoles('staff', 'coordinator'),
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<{ deleted: boolean; evidenceId: string }>>
  ) => {
    try {
      const result = await deleteJobEvidence(req.params.id, req.params.evidenceId, req.user!);
      res.json({ success: true, data: result });
    } catch (error) {
      handleJobError(res, error, 'DELETE_EVIDENCE_FAILED');
    }
  }
);

// POST /api/jobs/:id/complete
jobRouter.post(
  '/:id/complete',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<CompleteJobResponse>>) => {
    try {
      const result = await completeJobAtomic(req.params.id, req.user!, req.body);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      handleJobError(res, error, 'COMPLETE_JOB_FAILED');
    }
  }
);

// POST /api/jobs/:id/confirm-completion
jobRouter.post(
  '/:id/confirm-completion',
  requireRoles('customer'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
    try {
      const data = await confirmJobByCustomer(req.params.id, req.user!);
      res.status(200).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'CONFIRM_COMPLETION_FAILED');
    }
  }
);

// POST /api/jobs/:id/close
jobRouter.post(
  '/:id/close',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
    try {
      const data = await closeJobByCoordinator(req.params.id, req.user!);
      res.status(200).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'CLOSE_JOB_FAILED');
    }
  }
);

// POST /api/jobs/:id/reopen
jobRouter.post(
  '/:id/reopen',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
    try {
      const data = await reopenJobByCoordinator(req.params.id, req.user!, req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'REOPEN_JOB_FAILED');
    }
  }
);

// POST /api/jobs/:id/eta — Best-effort GPS ETA update or interpolated fallback
jobRouter.post(
  '/:id/eta',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<UpdateJobEtaResponse>>) => {
    try {
      const body = (req.body || {}) as UpdateJobEtaRequest;
      const data = await updateJobEtaFromGps(req.params.id, req.user!, body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'UPDATE_ETA_FAILED');
    }
  }
);

// POST /api/jobs/:id/delay-explanation — Staff explains delay and updates estimated delay
jobRouter.post(
  '/:id/delay-explanation',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ etaAt: string | null; staffDelayReason: string | null; estimatedDelayMinutes: number | null }>>) => {
    try {
      const body = (req.body || {}) as StaffDelayExplanationRequest;
      const updated = await submitStaffDelayExplanation(req.params.id, req.user!, body);
      res.status(200).json({
        success: true,
        data: {
          etaAt: updated.etaAt ? updated.etaAt.toISOString() : null,
          staffDelayReason: updated.staffDelayReason,
          estimatedDelayMinutes: updated.estimatedDelayMinutes,
        },
      });
    } catch (error) {
      handleJobError(res, error, 'SUBMIT_DELAY_EXPLANATION_FAILED');
    }
  }
);

// POST /api/jobs/:id/delay-notify-customer — Coordinator notifies customer about delay
jobRouter.post(
  '/:id/delay-notify-customer',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ etaAt: string | null; coordinatorNotifiedCustomerAt: string | null }>>) => {
    try {
      const body = (req.body || {}) as CoordinatorNotifyDelayRequest;
      const updated = await notifyCustomerAboutDelay(req.params.id, req.user!, body);
      res.status(200).json({
        success: true,
        data: {
          etaAt: updated.etaAt ? updated.etaAt.toISOString() : null,
          coordinatorNotifiedCustomerAt: updated.coordinatorNotifiedCustomerAt
            ? updated.coordinatorNotifiedCustomerAt.toISOString()
            : null,
        },
      });
    } catch (error) {
      handleJobError(res, error, 'NOTIFY_CUSTOMER_DELAY_FAILED');
    }
  }
);

// GET /api/jobs/:id/adjustments
jobRouter.get(
  '/:id/adjustments',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobAdjustmentsResponse>>) => {
    try {
      const data = await getJobAdjustments(req.params.id, req.user!);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'FETCH_ADJUSTMENTS_FAILED');
    }
  }
);

// POST /api/jobs/:id/adjustments/suggest
jobRouter.post(
  '/:id/adjustments/suggest',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<SuggestedBulkyAdjustment[]>>) => {
    try {
      const data = await suggestJobPriceAdjustments(req.params.id, req.user!);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'SUGGEST_ADJUSTMENTS_FAILED');
    }
  }
);

// POST /api/jobs/:id/adjustments
jobRouter.post(
  '/:id/adjustments',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobAdjustmentsResponse>>) => {
    try {
      const data = await createJobPriceAdjustment(
        req.params.id,
        req.user!,
        (req.body || {}) as CreatePriceAdjustmentRequest
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'CREATE_ADJUSTMENT_FAILED');
    }
  }
);

// PATCH /api/jobs/:id/adjustments/:adjId
jobRouter.patch(
  '/:id/adjustments/:adjId',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobAdjustmentsResponse>>) => {
    try {
      const data = await updateJobPriceAdjustment(
        req.params.id,
        req.params.adjId,
        req.user!,
        (req.body || {}) as UpdatePriceAdjustmentRequest
      );
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'UPDATE_ADJUSTMENT_FAILED');
    }
  }
);

// POST /api/jobs/:id/adjustments/:adjId/staff-confirm
jobRouter.post(
  '/:id/adjustments/:adjId/staff-confirm',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobAdjustmentsResponse>>) => {
    try {
      const data = await staffConfirmAdjustmentOnDevice(
        req.params.id,
        req.params.adjId,
        req.user!,
        (req.body || {}) as StaffConfirmAdjustmentOnDeviceRequest
      );
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'STAFF_CONFIRM_ADJUSTMENT_FAILED');
    }
  }
);

// POST /api/jobs/:id/adjustments/:adjId/resolve
jobRouter.post(
  '/:id/adjustments/:adjId/resolve',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobAdjustmentsResponse>>) => {
    try {
      const data = await coordinatorResolveAdjustment(
        req.params.adjId,
        req.user!,
        (req.body || {}) as CoordinatorResolveAdjustmentRequest
      );
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'RESOLVE_ADJUSTMENT_FAILED');
    }
  }
);

// GET /api/jobs/:id/incidents
jobRouter.get(
  '/:id/incidents',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobIncidentModel[]>>) => {
    try {
      const data = await listJobIncidents(req.params.id, req.user!);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'FETCH_INCIDENTS_FAILED');
    }
  }
);

// POST /api/jobs/:id/incidents
jobRouter.post(
  '/:id/incidents',
  requireRoles('staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobIncidentModel>>) => {
    try {
      const data = await reportJobIncident(req.params.id, req.user!, req.body || {});
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'REPORT_INCIDENT_FAILED');
    }
  }
);

// GET /api/jobs/:id/disputes
jobRouter.get(
  '/:id/disputes',
  requireRoles('customer', 'staff', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobDisputeModel[]>>) => {
    try {
      const data = await listJobDisputes(req.params.id, req.user!);
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'FETCH_DISPUTES_FAILED');
    }
  }
);

// POST /api/jobs/:id/disputes
jobRouter.post(
  '/:id/disputes',
  requireRoles('customer'),
  async (
    req: AuthenticatedRequest,
    res: Response<ApiResponse<{ dispute: JobDisputeModel; jobStatus: JobStatus; version: number }>>
  ) => {
    try {
      const data = await createJobDispute(req.params.id, req.user!, req.body || {});
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'CREATE_DISPUTE_FAILED');
    }
  }
);

// PATCH /api/jobs/:id/disputes/:disputeId/resolve
jobRouter.patch(
  '/:id/disputes/:disputeId/resolve',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<JobDisputeModel>>) => {
    try {
      const data = await resolveJobDispute(
        req.params.id,
        req.params.disputeId,
        req.user!,
        req.body || {}
      );
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'RESOLVE_DISPUTE_FAILED');
    }
  }
);

// POST /api/jobs/:id/disputes/finalize
jobRouter.post(
  '/:id/disputes/finalize',
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
    try {
      const data = await finalizeDisputedJob(req.params.id, req.user!, req.body || {});
      res.json({ success: true, data });
    } catch (error) {
      handleJobError(res, error, 'FINALIZE_DISPUTE_FAILED');
    }
  }
);
