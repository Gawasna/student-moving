import crypto from 'crypto';
import { createLogger } from '../utils/logger';

const jobLogger = createLogger('JobLifecycle');
import {
  AssignJobStaffRequest,
  AssignJobStaffResponse,
  AttachEvidenceRequest,
  AuthPrincipal,
  BULKY_ITEM_LABELS,
  BookingStatus,
  CompleteJobRequest,
  CompleteJobResponse,
  CompletionReceiptModel,
  CreateItemRequest,
  DispatchBookingRequest,
  DisputeStatus,
  EconomyBulkyItemInput,
  EndpointContact,
  EndpointPresence,
  EvidenceModel,
  EvidenceReviewStatus,
  EvidenceType,
  InspectItemRequest,
  InspectionCheckpoint,
  ItemCondition,
  ItemInspectionModel,
  ItemModel,
  ItemReconciliationStatus,
  ItemSource,
  JobIncidentModel,
  JobIncidentStatus,
  JobModel,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  PriceAdjustmentStatus,
  ReviewEvidenceRequest,
  STAFF_JOB_CONFLICT_WINDOW_HOURS,
  StaffCandidateDto,
  StaffDutyStatus,
  StaffRole,
  StaffStatus,
  SyncErrorCode,
  UpdateItemRequest,
  canAssignStaffToJob,
  canTransitionJob,
  isStaffChatAllowedForJobStatus,
} from '@student-moving/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { ENV } from '../config/env';
import { getStorage } from '../storage';
import {
  postBookingEventToCustomerChat,
  postJobAssignedToCustomerChat,
  syncStaffChatOnJobAssignment,
  syncStaffChatOnJobStatusChange,
} from './chat.service';
import { createAndDispatchNotification } from './notification.service';
import { realtimeHub } from '../realtime/socket';
import { mapDisputeToModel } from './dispute.service';
import {
  buildSettlementFromBooking,
  mapPriceAdjustmentToModel,
} from './price-adjustment.service';

export class JobMutationError extends Error {
  readonly statusCode: number;
  readonly code: SyncErrorCode | string;
  readonly conflict: boolean;

  constructor(
    statusCode: number,
    code: SyncErrorCode | string,
    message: string,
    conflict = false
  ) {
    super(message);
    this.name = 'JobMutationError';
    this.statusCode = statusCode;
    this.code = code;
    this.conflict = conflict;
  }
}

const DUTY_SORT_PRIORITY: Record<string, number> = {
  ON_DUTY: 0,
  AVAILABLE: 1,
  BUSY: 2,
  OFF_DUTY: 3,
  ON_LEAVE: 4,
};

async function notifyCoordinatorsOnJobProgress(params: {
  jobId: string;
  bookingId?: string | null;
  status: JobStatus | string;
  version: number;
  notifyTitle?: string;
  notifyBody?: string;
}): Promise<void> {
  const { jobId, bookingId, status, version, notifyTitle, notifyBody } = params;
  realtimeHub.emitToCoordinators('coordinator:job_updated', {
    jobId,
    bookingId: bookingId ?? null,
    status,
    version,
    updatedAt: new Date().toISOString(),
  });

  if (!notifyTitle || !notifyBody) return;
  try {
    let assignedCoordinatorId: string | null = null;
    let customerId: string | null = null;
    if (bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: { assignedCoordinatorId: true, customerId: true },
      });
      assignedCoordinatorId = booking?.assignedCoordinatorId ?? null;
      customerId = booking?.customerId ?? null;
    }
    const targets = assignedCoordinatorId
      ? [assignedCoordinatorId]
      : realtimeHub.getOnlineCoordinatorIds();
    await Promise.all([
      ...targets.map((recipientId) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId,
          type: NotificationType.ROOM_OFFER,
          title: notifyTitle,
          body: notifyBody,
          data: {
            jobId,
            ...(bookingId ? { bookingId } : {}),
            status,
          },
        })
      ),
      ...(customerId && bookingId
        ? [
            createAndDispatchNotification({
              recipientType: NotificationRecipientType.CUSTOMER,
              recipientId: customerId,
              type: NotificationType.ROOM_OFFER,
              title: notifyTitle,
              body: notifyBody,
              data: { jobId, bookingId, status },
            }),
            postBookingEventToCustomerChat({
              customerId,
              bookingId,
              summaryText: `${notifyTitle}: ${notifyBody}`,
            }),
          ]
        : []),
    ]);
  } catch (err) {
    jobLogger.warn('Failed to dispatch coordinator job progress notification', {
      jobId,
      status,
      error: (err as Error).message,
    });
  }
}

export const JOB_FULL_INCLUDE = {
  booking: { include: { customer: true } },
  assignedStaff: true,
  assignments: { include: { staff: true }, orderBy: { assignedAt: 'asc' as const } },
  items: { include: { inspections: true }, orderBy: { createdAt: 'asc' as const } },
  evidences: { orderBy: { capturedAt: 'asc' as const } },
  completionReceipt: { include: { signature: true } },
  priceAdjustments: { orderBy: { createdAt: 'asc' as const } },
  incidents: {
    where: { status: JobIncidentStatus.OPEN },
    include: { reportedByStaff: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
  },
  disputes: {
    include: {
      reportedByCustomer: { select: { displayName: true } },
      item: { select: { name: true } },
      resolvedByCoordinator: { select: { displayName: true } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapIncidentToModel(inc: any): JobIncidentModel {
  return {
    id: inc.id,
    jobId: inc.jobId,
    reportedByStaffId: inc.reportedByStaffId,
    reportedByStaffName: inc.reportedByStaff?.displayName ?? undefined,
    reason: inc.reason,
    note: inc.note ?? null,
    status: inc.status as JobIncidentStatus,
    resolvedByCoordinatorId: inc.resolvedByCoordinatorId ?? null,
    resolvedAt: inc.resolvedAt ? inc.resolvedAt.toISOString() : null,
    createdAt: inc.createdAt.toISOString(),
    updatedAt: inc.updatedAt.toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapCompletionReceiptToModel(receipt: any): CompletionReceiptModel | null {
  if (!receipt) return null;
  return {
    id: receipt.id,
    jobId: receipt.jobId,
    confirmedByName: receipt.confirmedByName,
    confirmedAt: receipt.confirmedAt.toISOString(),
    note: receipt.note ?? null,
    createdAt: receipt.createdAt.toISOString(),
    updatedAt: receipt.updatedAt.toISOString(),
    signature: receipt.signature
      ? {
          id: receipt.signature.id,
          receiptId: receipt.signature.receiptId,
          signerName: receipt.signature.signerName,
          storageKey: receipt.signature.storageKey,
          mimeType: receipt.signature.mimeType,
          signedAt: receipt.signature.signedAt.toISOString(),
          createdAt: receipt.signature.createdAt.toISOString(),
          updatedAt: receipt.signature.updatedAt.toISOString(),
        }
      : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapEvidenceToModel(e: any): EvidenceModel {
  return {
    id: e.id,
    jobId: e.jobId,
    itemId: e.itemId,
    capturedByStaffId: e.capturedByStaffId ?? null,
    type: e.type as EvidenceType,
    storageKey: e.storageKey,
    mimeType: e.mimeType,
    fileSize: Number(e.fileSize),
    capturedAt: e.capturedAt.toISOString(),
    latitude: e.latitude !== null && e.latitude !== undefined ? Number(e.latitude) : null,
    longitude: e.longitude !== null && e.longitude !== undefined ? Number(e.longitude) : null,
    reviewStatus: (e.reviewStatus as EvidenceReviewStatus) ?? EvidenceReviewStatus.PENDING,
    reviewNote: e.reviewNote ?? null,
    reviewedByCoordinatorId: e.reviewedByCoordinatorId ?? null,
    reviewedAt: e.reviewedAt ? e.reviewedAt.toISOString() : null,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapJobToModel(j: any): JobModel {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assignmentRows: any[] = Array.isArray(j.assignments) ? j.assignments : [];
  const assignedStaffIds =
    assignmentRows.length > 0
      ? assignmentRows.map((a) => a.staffId as string)
      : [j.assignedStaffId as string];
  const assignedStaffList =
    assignmentRows.length > 0
      ? assignmentRows
          .filter((a) => Boolean(a.staff))
          .map((a) => ({
            id: a.staff.id,
            phone: a.staff.phone,
            displayName: a.staff.displayName,
            status: a.staff.status,
            createdAt: a.staff.createdAt.toISOString(),
            updatedAt: a.staff.updatedAt.toISOString(),
          }))
      : j.assignedStaff
        ? [
            {
              id: j.assignedStaff.id,
              phone: j.assignedStaff.phone,
              displayName: j.assignedStaff.displayName,
              status: j.assignedStaff.status,
              createdAt: j.assignedStaff.createdAt.toISOString(),
              updatedAt: j.assignedStaff.updatedAt.toISOString(),
            },
          ]
        : undefined;

  return {
    id: j.id,
    bookingId: j.bookingId,
    assignedStaffId: assignedStaffIds[0] ?? j.assignedStaffId,
    assignedStaffIds,
    scheduledAt: j.scheduledAt.toISOString(),
    status: j.status,
    version: j.version,
    pickupCheckinAt: j.pickupCheckinAt ? j.pickupCheckinAt.toISOString() : null,
    deliveryAt: j.deliveryAt ? j.deliveryAt.toISOString() : null,
    estimatedDurationMinutes: j.estimatedDurationMinutes ?? null,
    etaAt: j.etaAt ? j.etaAt.toISOString() : null,
    actualArrivalAt: j.actualArrivalAt ? j.actualArrivalAt.toISOString() : null,
    delayStatus: j.delayStatus ?? undefined,
    delayDetectedAt: j.delayDetectedAt ? j.delayDetectedAt.toISOString() : null,
    staffDelayReason: j.staffDelayReason ?? null,
    estimatedDelayMinutes: j.estimatedDelayMinutes ?? null,
    staffDelayReportedAt: j.staffDelayReportedAt ? j.staffDelayReportedAt.toISOString() : null,
    coordinatorNotifiedCustomerAt: j.coordinatorNotifiedCustomerAt
      ? j.coordinatorNotifiedCustomerAt.toISOString()
      : null,
    customerDelayReportedAt: j.customerDelayReportedAt
      ? j.customerDelayReportedAt.toISOString()
      : null,
    abandonedReason: j.abandonedReason,
    createdAt: j.createdAt.toISOString(),
    updatedAt: j.updatedAt.toISOString(),
    booking: j.booking
      ? {
          id: j.booking.id,
          customerId: j.booking.customerId,
          pickupAddress: j.booking.pickupAddress,
          dropoffAddress: j.booking.dropoffAddress,
          estimatedDurationMinutes: j.booking.estimatedDurationMinutes ?? null,
          estimatedVolume: Number(j.booking.estimatedVolume),
          estimatedPrice: j.booking.estimatedPrice ?? null,
          finalPrice: j.booking.finalPrice ?? null,
          contactPhone: j.booking.contactPhone ?? null,
          pickupPresence: (j.booking.pickupPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
          dropoffPresence: (j.booking.dropoffPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
          pickupContact: (j.booking.pickupContact as EndpointContact | null) ?? null,
          dropoffContact: (j.booking.dropoffContact as EndpointContact | null) ?? null,
          rideAlong: Boolean(j.booking.rideAlong),
          bulkyItems: j.booking.bulkyItems ?? null,
          preferredTime: j.booking.preferredTime.toISOString(),
          status: j.booking.status,
          cancellationReason: j.booking.cancellationReason ?? null,
          cancelledAt: j.booking.cancelledAt ? j.booking.cancelledAt.toISOString() : null,
          createdAt: j.booking.createdAt.toISOString(),
          updatedAt: j.booking.updatedAt.toISOString(),
          customer: j.booking.customer
            ? {
                id: j.booking.customer.id,
                phone: j.booking.customer.phone,
                displayName: j.booking.customer.displayName,
                createdAt: j.booking.customer.createdAt.toISOString(),
                updatedAt: j.booking.customer.updatedAt.toISOString(),
              }
            : undefined,
        }
      : undefined,
    assignedStaff: j.assignedStaff
      ? {
          id: j.assignedStaff.id,
          phone: j.assignedStaff.phone,
          displayName: j.assignedStaff.displayName,
          status: j.assignedStaff.status,
          createdAt: j.assignedStaff.createdAt.toISOString(),
          updatedAt: j.assignedStaff.updatedAt.toISOString(),
        }
      : undefined,
    assignedStaffList,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (j.items || []).map((i: any) => ({
      id: i.id,
      jobId: i.jobId,
      createdByStaffId: i.createdByStaffId ?? null,
      name: i.name,
      quantity: i.quantity,
      source: i.source ?? ItemSource.STAFF_ADDED,
      reconciliationStatus: i.reconciliationStatus ?? ItemReconciliationStatus.EXTRA,
      declaredQuantity: i.declaredQuantity ?? null,
      bulkyItemType: i.bulkyItemType ?? null,
      weightKg: i.weightKg ?? null,
      createdAt: i.createdAt.toISOString(),
      updatedAt: i.updatedAt.toISOString(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inspections: (i.inspections || []).map((insp: any) => ({
        id: insp.id,
        itemId: insp.itemId,
        inspectedByStaffId: insp.inspectedByStaffId ?? null,
        checkpoint: insp.checkpoint,
        quantity: insp.quantity,
        condition: insp.condition,
        note: insp.note,
        inspectedAt: insp.inspectedAt.toISOString(),
        createdAt: insp.createdAt.toISOString(),
        updatedAt: insp.updatedAt.toISOString(),
      })),
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    evidences: (j.evidences || []).map(mapEvidenceToModel),
    completionReceipt: mapCompletionReceiptToModel(j.completionReceipt),
    priceAdjustments: Array.isArray(j.priceAdjustments)
      ? j.priceAdjustments.map(mapPriceAdjustmentToModel)
      : undefined,
    settlement:
      j.booking && Array.isArray(j.priceAdjustments)
        ? buildSettlementFromBooking(
            j.booking,
            j.priceAdjustments.map(mapPriceAdjustmentToModel)
          )
        : undefined,
    activeIncident:
      Array.isArray(j.incidents) && j.incidents.length > 0
        ? mapIncidentToModel(j.incidents[0])
        : null,
    disputes: Array.isArray(j.disputes) ? j.disputes.map(mapDisputeToModel) : undefined,
  };
}

async function assertNoOpenIncident(jobId: string): Promise<void> {
  const openIncident = await prisma.jobIncident.findFirst({
    where: { jobId, status: JobIncidentStatus.OPEN },
    select: { id: true },
  });
  if (openIncident) {
    throw new JobMutationError(
      409,
      'JOB_INCIDENT_LOCKED',
      'Chuyến đang tạm khóa tiến độ để chờ điều phối viên xử lý sự cố.'
    );
  }
}

export function assertJobOwnership(
  job: { assignedStaffId: string; assignments?: Array<{ staffId: string }> },
  actor: AuthPrincipal
): void {
  if (actor.role === 'coordinator') {
    return;
  }
  if (actor.role === 'staff') {
    const isAssigned =
      job.assignments && job.assignments.length > 0
        ? job.assignments.some((a) => a.staffId === actor.id)
        : job.assignedStaffId === actor.id;
    if (isAssigned) {
      return;
    }
  }
  throw new JobMutationError(
    403,
    'FORBIDDEN',
    'Bạn không có quyền thao tác trên công việc này.'
  );
}

function assertMutableJob(status: string): void {
  if (status === JobStatus.COMPLETED || status === JobStatus.ABANDONED) {
    throw new JobMutationError(
      400,
      'INVALID_TRANSITION',
      `Không thể chỉnh sửa công việc đã ở trạng thái ${status}.`
    );
  }
}

const LINEAR_JOB_PROGRESS_RANK: Partial<Record<JobStatus, number>> = {
  [JobStatus.ASSIGNED]: 0,
  [JobStatus.IN_PROGRESS]: 1,
  [JobStatus.PICKUP_COMPLETED]: 2,
  [JobStatus.IN_TRANSIT]: 3,
  [JobStatus.DELIVERY_INSPECTION]: 4,
  [JobStatus.COMPLETED]: 5,
};

function isForwardSyncAlreadySatisfied(currentStatus: JobStatus, targetStatus: JobStatus): boolean {
  if (currentStatus === JobStatus.ABANDONED || targetStatus === JobStatus.ABANDONED) {
    return false;
  }
  const currentRank = LINEAR_JOB_PROGRESS_RANK[currentStatus];
  const targetRank = LINEAR_JOB_PROGRESS_RANK[targetStatus];
  if (currentRank === undefined || targetRank === undefined) return false;
  return currentRank >= targetRank;
}

export async function checkInJob(
  jobId: string,
  actor: AuthPrincipal,
  dto: { pickupCheckinAt?: string; expectedVersion?: number },
  options?: { idempotentSync?: boolean }
): Promise<{ checkedInAt: string; version: number }> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { select: { staffId: true } } },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  await assertNoOpenIncident(jobId);

  if (
    options?.idempotentSync &&
    isForwardSyncAlreadySatisfied(job.status as JobStatus, JobStatus.IN_PROGRESS)
  ) {
    return {
      checkedInAt: (job.pickupCheckinAt ?? new Date()).toISOString(),
      version: job.version,
    };
  }

  const transitionCheck = canTransitionJob(job.status as JobStatus, JobStatus.IN_PROGRESS);
  if (!transitionCheck.allowed) {
    throw new JobMutationError(
      400,
      'INVALID_TRANSITION',
      transitionCheck.reason || 'Invalid transition'
    );
  }

  if (dto.expectedVersion !== undefined && Number(dto.expectedVersion) !== job.version) {
    throw new JobMutationError(
      409,
      'OCC_CONFLICT',
      `OCC Conflict: Expected version ${dto.expectedVersion} does not match current version ${job.version}`,
      true
    );
  }

  const checkinTime = dto.pickupCheckinAt ? new Date(dto.pickupCheckinAt) : new Date();
  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      pickupCheckinAt: checkinTime,
      status: JobStatus.IN_PROGRESS,
      version: { increment: 1 },
    },
  });

  void notifyCoordinatorsOnJobProgress({
    jobId: updated.id,
    bookingId: updated.bookingId,
    status: updated.status,
    version: updated.version,
    notifyTitle: 'Nhân viên đã check-in đơn',
    notifyBody: `${actor.displayName} đã bắt đầu thực hiện công việc #${updated.id.slice(0, 8)}.`,
  });

  return { checkedInAt: checkinTime.toISOString(), version: updated.version };
}

async function assertNoUnresolvedAdjustments(jobId: string): Promise<void> {
  const unresolvedCount = await prisma.priceAdjustment.count({
    where: {
      jobId,
      status: {
        in: [
          PriceAdjustmentStatus.DRAFT,
          PriceAdjustmentStatus.PENDING_CUSTOMER,
          PriceAdjustmentStatus.PENDING_COORDINATOR,
          PriceAdjustmentStatus.DISPUTED,
        ],
      },
    },
  });
  if (unresolvedCount > 0) {
    throw new JobMutationError(
      409,
      'UNRESOLVED_PRICE_ADJUSTMENTS',
      `Còn ${unresolvedCount} khoản điều chỉnh giá chưa được điều phối viên chốt (hoặc đang tranh chấp). Vui lòng chốt trước khi hoàn tất đơn.`
    );
  }
}

export async function updateJobStatus(
  jobId: string,
  actor: AuthPrincipal,
  dto: { status: JobStatus; expectedVersion?: number; abandonedReason?: string },
  options?: { idempotentSync?: boolean }
): Promise<{ status: JobStatus; version: number }> {
  if (!dto.status) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Target status is required');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: { customerId: true, estimatedDurationMinutes: true, pickupPresence: true },
      },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  if (dto.status !== JobStatus.ABANDONED) {
    await assertNoOpenIncident(jobId);
  }

  // Multi-staff offline sync: if a teammate already moved the job to or past this linear step
  // (excluding terminal COMPLETED/ABANDONED), treat this sync step as idempotent.
  if (
    options?.idempotentSync &&
    dto.status !== JobStatus.COMPLETED &&
    isForwardSyncAlreadySatisfied(job.status as JobStatus, dto.status)
  ) {
    return { status: job.status as JobStatus, version: job.version };
  }

  const actorRole = actor.role === 'coordinator' ? StaffRole.COORDINATOR : StaffRole.STAFF;
  const transitionCheck = canTransitionJob(job.status as JobStatus, dto.status, {
    abandonedReason: dto.abandonedReason,
    actorRole,
  });
  if (!transitionCheck.allowed) {
    throw new JobMutationError(
      400,
      'INVALID_TRANSITION',
      transitionCheck.reason || 'Invalid transition'
    );
  }

  if (dto.expectedVersion !== undefined && Number(dto.expectedVersion) !== job.version) {
    throw new JobMutationError(
      409,
      'OCC_CONFLICT',
      `OCC Conflict: Expected version ${dto.expectedVersion} does not match current version ${job.version}`,
      true
    );
  }

  if (dto.status === JobStatus.COMPLETED) {
    await assertNoUnresolvedAdjustments(jobId);
  }

  if (
    dto.status === JobStatus.IN_TRANSIT &&
    job.booking.pickupPresence === EndpointPresence.UNATTENDED
  ) {
    const pickupEvidenceCount = await prisma.evidence.count({
      where: {
        jobId,
        type: { in: [EvidenceType.PICKUP, EvidenceType.DAMAGE] },
      },
    });
    if (pickupEvidenceCount < 1) {
      throw new JobMutationError(
        400,
        'VALIDATION_ERROR',
        'Pickup không tiếp xúc yêu cầu chụp ít nhất 1 ảnh bằng chứng hiện trạng trước khi rời điểm lấy.'
      );
    }
  }

  const now = new Date();
  const transitDurationMin =
    job.estimatedDurationMinutes ?? job.booking.estimatedDurationMinutes ?? 30;
  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: dto.status,
      version: { increment: 1 },
      ...(dto.status === JobStatus.IN_TRANSIT
        ? { etaAt: new Date(now.getTime() + transitDurationMin * 60_000) }
        : {}),
      ...(dto.status === JobStatus.DELIVERY_INSPECTION ? { actualArrivalAt: now } : {}),
      ...(dto.status === JobStatus.COMPLETED ? { completedAt: now } : {}),
      ...(dto.status === JobStatus.ABANDONED && dto.abandonedReason
        ? { abandonedReason: dto.abandonedReason.trim() }
        : {}),
    },
  });

  if (updated.status === JobStatus.ABANDONED) {
    await prisma.jobIncident.updateMany({
      where: { jobId: updated.id, status: JobIncidentStatus.OPEN },
      data: {
        status: JobIncidentStatus.RESOLVED_ABANDONED,
        resolvedByCoordinatorId: actor.role === 'coordinator' ? actor.id : null,
        resolvedAt: now,
      },
    });
  }

  await syncStaffChatOnJobStatusChange({
    jobId: updated.id,
    customerId: job.booking.customerId,
    assignedStaffId: updated.assignedStaffId,
    newStatus: updated.status as JobStatus,
  });

  jobLogger.info('Status transitioned', {
    jobId: updated.id,
    from: job.status,
    to: updated.status,
    actorId: actor.id,
    version: updated.version,
  });

  void notifyCoordinatorsOnJobProgress({
    jobId: updated.id,
    bookingId: updated.bookingId,
    status: updated.status,
    version: updated.version,
    notifyTitle: 'Cập nhật tiến độ công việc',
    notifyBody: `Công việc #${updated.id.slice(0, 8)} đã chuyển sang trạng thái ${updated.status}.`,
  });

  return { status: updated.status as JobStatus, version: updated.version };
}

function normalizeRequestedStaffIds(dto: { staffId?: string; staffIds?: string[] }): string[] {
  const rawList =
    Array.isArray(dto.staffIds) && dto.staffIds.length > 0
      ? dto.staffIds
      : dto.staffId
        ? [dto.staffId]
        : [];
  const seen = new Set<string>();
  const uniqueIds: string[] = [];
  for (const id of rawList) {
    if (typeof id !== 'string') continue;
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    uniqueIds.push(trimmed);
  }
  if (uniqueIds.length === 0) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Vui lòng chọn ít nhất một nhân viên (staffIds).'
    );
  }
  return uniqueIds;
}

const ACTIVE_JOB_STATUSES_FOR_CONFLICT: JobStatus[] = [
  JobStatus.ASSIGNED,
  JobStatus.IN_PROGRESS,
  JobStatus.PICKUP_COMPLETED,
  JobStatus.IN_TRANSIT,
  JobStatus.DELIVERY_INSPECTION,
];

async function lockAndValidateStaffIds(
  tx: Prisma.TransactionClient,
  staffIds: string[],
  requiredCount: number
) {
  if (staffIds.length !== requiredCount) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      `Đơn này yêu cầu phân công đúng ${requiredCount} nhân viên (hiện chọn ${staffIds.length}).`
    );
  }

  // Acquire row-level locks in deterministic ID order to prevent deadlocks on concurrent dispatches
  const sortedIds = [...staffIds].sort();
  await tx.$queryRaw`
    SELECT id FROM "staff"
    WHERE id IN (${Prisma.join(sortedIds.map((id) => Prisma.sql`${id}::uuid`))})
    ORDER BY id ASC
    FOR UPDATE
  `;

  const staffRows = await tx.staff.findMany({
    where: { id: { in: staffIds } },
  });
  const staffMap = new Map(staffRows.map((s) => [s.id, s]));

  const validated = [];
  for (const id of staffIds) {
    const staff = staffMap.get(id);
    if (!staff) {
      throw new JobMutationError(404, 'NOT_FOUND', `Staff ${id} not found`);
    }
    const assignCheck = canAssignStaffToJob(staff.role as StaffRole);
    if (!assignCheck.allowed) {
      throw new JobMutationError(
        400,
        'ASSIGNMENT_ROLE_VIOLATION',
        assignCheck.reason || 'Assignment forbidden'
      );
    }
    if (staff.status !== StaffStatus.ACTIVE) {
      throw new JobMutationError(
        409,
        'STAFF_INACTIVE',
        `Nhân viên ${staff.displayName} hiện không hoạt động (INACTIVE), không thể phân công.`
      );
    }
    validated.push(staff);
  }

  return validated;
}

async function assertNoStaffScheduleConflict(
  tx: Prisma.TransactionClient,
  staffIds: string[],
  scheduledAt: Date,
  excludeJobId?: string
): Promise<void> {
  const halfWindowMs = STAFF_JOB_CONFLICT_WINDOW_HOURS * 60 * 60 * 1000;
  const windowStart = new Date(scheduledAt.getTime() - halfWindowMs);
  const windowEnd = new Date(scheduledAt.getTime() + halfWindowMs);

  const conflict = await tx.jobAssignment.findFirst({
    where: {
      staffId: { in: staffIds },
      job: {
        ...(excludeJobId ? { id: { not: excludeJobId } } : {}),
        status: { in: ACTIVE_JOB_STATUSES_FOR_CONFLICT },
        scheduledAt: {
          gte: windowStart,
          lte: windowEnd,
        },
      },
    },
    include: {
      staff: { select: { displayName: true } },
      job: { select: { id: true, scheduledAt: true } },
    },
  });

  if (conflict) {
    throw new JobMutationError(
      409,
      'STAFF_SCHEDULE_CONFLICT',
      `Nhân viên ${conflict.staff.displayName} đã có lịch thực hiện công việc #${conflict.job.id.slice(0, 8)} trùng khung giờ (±${STAFF_JOB_CONFLICT_WINDOW_HOURS} giờ).`,
      true
    );
  }
}

export async function listDispatchStaffCandidates(
  search?: string
): Promise<StaffCandidateDto[]> {
  const trimmedSearch = search?.trim();
  const [staffList, activeCounts] = await Promise.all([
    prisma.staff.findMany({
      where: {
        role: StaffRole.STAFF,
        status: StaffStatus.ACTIVE,
        ...(trimmedSearch
          ? {
              OR: [
                { displayName: { contains: trimmedSearch, mode: 'insensitive' } },
                { phone: { contains: trimmedSearch } },
              ],
            }
          : {}),
      },
      orderBy: [{ dutyStatus: 'desc' }, { displayName: 'asc' }],
      select: {
        id: true,
        phone: true,
        displayName: true,
        status: true,
        dutyStatus: true,
      },
    }),
    prisma.jobAssignment.groupBy({
      by: ['staffId'],
      where: {
        job: {
          status: {
            notIn: [
              JobStatus.COMPLETED,
              JobStatus.CLIENT_CONFIRMED,
              JobStatus.CLOSED,
              JobStatus.ABANDONED,
            ],
          },
        },
      },
      _count: { id: true },
    }),
  ]);

  const countMap = new Map<string, number>();
  for (const row of activeCounts) {
    countMap.set(row.staffId, row._count.id);
  }

  return staffList
    .map((s) => ({
      id: s.id,
      phone: s.phone,
      displayName: s.displayName,
      status: s.status as StaffStatus,
      dutyStatus: s.dutyStatus as StaffDutyStatus,
      activeJobCount: countMap.get(s.id) ?? 0,
      isOnline: realtimeHub.isUserOnline(s.id),
    }))
    .sort((a, b) => {
      const onlineDiff = Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline));
      if (onlineDiff !== 0) return onlineDiff;
      const dutyDiff =
        (DUTY_SORT_PRIORITY[a.dutyStatus] ?? 9) - (DUTY_SORT_PRIORITY[b.dutyStatus] ?? 9);
      if (dutyDiff !== 0) return dutyDiff;
      return a.displayName.localeCompare(b.displayName, 'vi');
    });
}

export async function dispatchBookingToJob(
  bookingId: string,
  dto: DispatchBookingRequest
): Promise<JobModel> {
  const requestedStaffIds = normalizeRequestedStaffIds(dto);

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { job: { include: { assignments: { select: { staffId: true } } } } },
  });

  if (!booking) {
    throw new JobMutationError(404, 'NOT_FOUND', `Booking ${bookingId} not found`);
  }

  if (booking.status !== BookingStatus.CONFIRMED) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Chỉ có thể điều phối đơn đã xác nhận (CONFIRMED). Trạng thái hiện tại: ${booking.status}`
    );
  }

  if (booking.job) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Đơn #${bookingId.slice(0, 8)} đã được chuyển thành công việc trước đó.`
    );
  }

  let scheduledAt = booking.preferredTime;
  if (dto.scheduledAt) {
    const parsed = new Date(dto.scheduledAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'scheduledAt must be a valid ISO date string');
    }
    scheduledAt = parsed;
  }

  const requiredStaffCount = 1 + Math.max(0, booking.laborHelperCount ?? 0);
  const lockedFinalPrice = booking.finalPrice ?? booking.estimatedPrice ?? null;

  const { createdJob, staffList } = await prisma.$transaction(async (tx) => {
    const latestBooking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { job: true },
    });
    if (!latestBooking || latestBooking.status !== BookingStatus.CONFIRMED || latestBooking.job) {
      throw new JobMutationError(
        409,
        'STATE_TRANSITION_ERROR',
        `Đơn #${bookingId.slice(0, 8)} đã được điều phối hoặc thay đổi trạng thái.`
      );
    }

    const validatedStaff = await lockAndValidateStaffIds(
      tx,
      requestedStaffIds,
      requiredStaffCount
    );
    await assertNoStaffScheduleConflict(tx, requestedStaffIds, scheduledAt);

    const job = await tx.job.create({
      data: {
        bookingId: booking.id,
        assignedStaffId: validatedStaff[0].id,
        scheduledAt,
        estimatedDurationMinutes: booking.estimatedDurationMinutes ?? null,
        etaAt: scheduledAt,
        status: JobStatus.ASSIGNED,
        version: 1,
      },
    });

    await tx.jobAssignment.createMany({
      data: validatedStaff.map((s) => ({
        jobId: job.id,
        staffId: s.id,
      })),
    });

    const bulkyItems = Array.isArray(latestBooking.bulkyItems)
      ? (latestBooking.bulkyItems as unknown as EconomyBulkyItemInput[])
      : [];
    const baselineItems = bulkyItems
      .filter((b) => b && typeof b.type === 'string' && Number(b.quantity) > 0)
      .map((b) => ({
        jobId: job.id,
        name: BULKY_ITEM_LABELS[b.type] ?? b.type,
        quantity: Math.floor(Number(b.quantity)),
        declaredQuantity: Math.floor(Number(b.quantity)),
        source: ItemSource.BOOKING,
        reconciliationStatus: ItemReconciliationStatus.MATCHED,
        bulkyItemType: b.type,
      }));
    if (baselineItems.length > 0) {
      await tx.item.createMany({ data: baselineItems });
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONVERTED,
        ...(lockedFinalPrice != null ? { finalPrice: lockedFinalPrice } : {}),
      },
    });

    return { createdJob: job, staffList: validatedStaff };
  });

  try {
    const staffNames = staffList.map((s) => s.displayName).join(', ');
    await syncStaffChatOnJobAssignment({
      jobId: createdJob.id,
      customerId: booking.customerId,
      newStaffId: staffList[0].id,
      newStaffIds: staffList.map((s) => s.id),
    });
    await postJobAssignedToCustomerChat({
      customerId: booking.customerId,
      jobId: createdJob.id,
      bookingId: booking.id,
      staffDisplayName: staffNames,
      staffPhone: staffList[0].phone,
    });
    await Promise.all(
      staffList.map((staff) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId: staff.id,
          type: NotificationType.ROOM_CLAIMED,
          title: 'Bạn được phân công chuyến mới',
          body: `Đơn #${booking.id.slice(0, 8)}: ${booking.pickupAddress} → ${booking.dropoffAddress}`,
          data: { jobId: createdJob.id, bookingId: booking.id },
          skipPushIfOnline: true,
        })
      )
    );
  } catch (sideEffectErr) {
    jobLogger.warn('Post-dispatch side effects failed partially', {
      jobId: createdJob.id,
      bookingId: booking.id,
      error: (sideEffectErr as Error).message,
    });
  }

  jobLogger.info('Dispatched booking to job', {
    bookingId: booking.id,
    jobId: createdJob.id,
    staffIds: staffList.map((s) => s.id),
    finalPrice: lockedFinalPrice,
  });

  const fullJob = await prisma.job.findUniqueOrThrow({
    where: { id: createdJob.id },
    include: JOB_FULL_INCLUDE,
  });

  return mapJobToModel(fullJob);
}

export async function assignJobStaff(
  jobId: string,
  dto: AssignJobStaffRequest,
  coordinatorId?: string
): Promise<AssignJobStaffResponse> {
  const requestedStaffIds = normalizeRequestedStaffIds(dto);

  const { updated, previousStaffIds, nextStaffIds } = await prisma.$transaction(async (tx) => {
    const job = await tx.job.findUnique({
      where: { id: jobId },
      include: {
        booking: { select: { customerId: true, laborHelperCount: true } },
        assignments: { select: { staffId: true } },
      },
    });
    if (!job) {
      throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
    }

    if (
      job.status === JobStatus.COMPLETED ||
      job.status === JobStatus.CLIENT_CONFIRMED ||
      job.status === JobStatus.CLOSED ||
      job.status === JobStatus.ABANDONED
    ) {
      throw new JobMutationError(
        409,
        'STATE_TRANSITION_ERROR',
        `Không thể đổi nhân viên khi công việc đã ở trạng thái ${job.status}.`
      );
    }

    if (dto.expectedVersion !== undefined && Number(dto.expectedVersion) !== job.version) {
      throw new JobMutationError(
        409,
        'OCC_CONFLICT',
        `OCC Conflict: Expected version ${dto.expectedVersion} does not match current version ${job.version}`,
        true
      );
    }

    const requiredStaffCount = 1 + Math.max(0, job.booking.laborHelperCount ?? 0);
    const validatedStaff = await lockAndValidateStaffIds(
      tx,
      requestedStaffIds,
      requiredStaffCount
    );
    await assertNoStaffScheduleConflict(tx, requestedStaffIds, job.scheduledAt, jobId);

    const prevIds =
      job.assignments.length > 0
        ? job.assignments.map((a) => a.staffId)
        : [job.assignedStaffId];

    await tx.jobAssignment.deleteMany({ where: { jobId } });
    await tx.jobAssignment.createMany({
      data: validatedStaff.map((s) => ({
        jobId,
        staffId: s.id,
      })),
    });

    const updatedJob = await tx.job.update({
      where: { id: jobId },
      data: {
        assignedStaffId: validatedStaff[0].id,
        version: { increment: 1 },
      },
      include: { booking: { select: { customerId: true } } },
    });

    await tx.jobIncident.updateMany({
      where: { jobId, status: JobIncidentStatus.OPEN },
      data: {
        status: JobIncidentStatus.RESOLVED_REASSIGNED,
        resolvedByCoordinatorId: coordinatorId ?? null,
        resolvedAt: new Date(),
      },
    });

    return {
      updated: updatedJob,
      previousStaffIds: prevIds,
      nextStaffIds: validatedStaff.map((s) => s.id),
    };
  });

  if (isStaffChatAllowedForJobStatus(updated.status as JobStatus)) {
    await syncStaffChatOnJobAssignment({
      jobId: updated.id,
      customerId: updated.booking.customerId,
      newStaffId: nextStaffIds[0],
      newStaffIds: nextStaffIds,
      oldStaffId: previousStaffIds[0],
      oldStaffIds: previousStaffIds,
    });
  }

  jobLogger.info('Assigned staff', {
    jobId: updated.id,
    staffIds: nextStaffIds,
    version: updated.version,
  });

  return {
    assignedStaffId: updated.assignedStaffId,
    assignedStaffIds: nextStaffIds,
    version: updated.version,
  };
}

export async function createJobItem(
  jobId: string,
  actor: AuthPrincipal,
  dto: CreateItemRequest
): Promise<ItemModel> {
  const name = typeof dto.name === 'string' ? dto.name.trim() : '';
  const quantity = Number(dto.quantity);

  if (!name || name.length > 255) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Item name must be 1..255 characters');
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Item quantity must be a positive integer');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { select: { staffId: true } } },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  assertMutableJob(job.status);
  await assertNoOpenIncident(jobId);

  const weightKg =
    dto.weightKg !== undefined && dto.weightKg !== null ? Number(dto.weightKg) : null;
  if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 0)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'weightKg must be a non-negative number');
  }
  const bulkyItemType =
    typeof dto.bulkyItemType === 'string' && dto.bulkyItemType.trim()
      ? dto.bulkyItemType.trim()
      : null;

  const item = dto.id
    ? await prisma.item.upsert({
        where: { id: dto.id },
        update: { name, quantity, weightKg, bulkyItemType },
        create: {
          id: dto.id,
          jobId,
          createdByStaffId: actor.id,
          name,
          quantity,
          source: ItemSource.STAFF_ADDED,
          reconciliationStatus: ItemReconciliationStatus.EXTRA,
          weightKg,
          bulkyItemType,
        },
        include: { inspections: true },
      })
    : await prisma.item.create({
        data: {
          jobId,
          createdByStaffId: actor.id,
          name,
          quantity,
          source: ItemSource.STAFF_ADDED,
          reconciliationStatus: ItemReconciliationStatus.EXTRA,
          weightKg,
          bulkyItemType,
        },
        include: { inspections: true },
      });

  return {
    id: item.id,
    jobId: item.jobId,
    createdByStaffId: item.createdByStaffId,
    name: item.name,
    quantity: item.quantity,
    source: item.source as ItemSource,
    reconciliationStatus: item.reconciliationStatus as ItemReconciliationStatus,
    declaredQuantity: item.declaredQuantity ?? null,
    bulkyItemType: item.bulkyItemType ?? null,
    weightKg: item.weightKg ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    inspections: item.inspections.map((insp) => ({
      id: insp.id,
      itemId: insp.itemId,
      inspectedByStaffId: insp.inspectedByStaffId,
      checkpoint: insp.checkpoint as InspectionCheckpoint,
      quantity: insp.quantity,
      condition: insp.condition as ItemCondition,
      note: insp.note,
      inspectedAt: insp.inspectedAt.toISOString(),
      createdAt: insp.createdAt.toISOString(),
      updatedAt: insp.updatedAt.toISOString(),
    })),
  };
}

export async function updateJobItem(
  itemId: string,
  actor: AuthPrincipal,
  dto: UpdateItemRequest
): Promise<ItemModel> {
  const existing = await prisma.item.findUnique({
    where: { id: itemId },
    include: { job: { include: { assignments: { select: { staffId: true } } } } },
  });
  if (!existing) {
    throw new JobMutationError(404, 'NOT_FOUND', `Item ${itemId} not found`);
  }
  assertJobOwnership(existing.job, actor);
  assertMutableJob(existing.job.status);
  await assertNoOpenIncident(existing.jobId);

  const data: {
    name?: string;
    quantity?: number;
    weightKg?: number | null;
    reconciliationStatus?: ItemReconciliationStatus;
    bulkyItemType?: string | null;
  } = {};
  if (dto.name !== undefined) {
    const trimmed = dto.name.trim();
    if (!trimmed || trimmed.length > 255) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'Item name must be 1..255 characters');
    }
    data.name = trimmed;
  }
  if (dto.quantity !== undefined) {
    const qty = Number(dto.quantity);
    if (!Number.isInteger(qty) || qty < 0) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'Item quantity must be a non-negative integer');
    }
    if (qty === 0 && existing.source !== ItemSource.BOOKING) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'Only baseline booking items can be set to 0 (MISSING)');
    }
    data.quantity = qty;
  }
  if (dto.weightKg !== undefined) {
    if (dto.weightKg === null) {
      data.weightKg = null;
    } else {
      const weight = Number(dto.weightKg);
      if (!Number.isFinite(weight) || weight < 0) {
        throw new JobMutationError(400, 'VALIDATION_ERROR', 'weightKg must be a non-negative number');
      }
      data.weightKg = weight;
    }
  }
  if (dto.bulkyItemType !== undefined) {
    data.bulkyItemType = dto.bulkyItemType ? dto.bulkyItemType.trim() : null;
  }
  if (dto.reconciliationStatus !== undefined) {
    data.reconciliationStatus = dto.reconciliationStatus;
  } else if (data.quantity !== undefined && existing.source === ItemSource.BOOKING) {
    const declared = existing.declaredQuantity ?? existing.quantity;
    if (data.quantity === 0) {
      data.reconciliationStatus = ItemReconciliationStatus.MISSING;
    } else if (data.quantity !== declared) {
      data.reconciliationStatus = ItemReconciliationStatus.ADJUSTED;
    } else {
      data.reconciliationStatus = ItemReconciliationStatus.MATCHED;
    }
  }

  const updated = await prisma.item.update({
    where: { id: itemId },
    data,
    include: { inspections: true },
  });

  return {
    id: updated.id,
    jobId: updated.jobId,
    createdByStaffId: updated.createdByStaffId,
    name: updated.name,
    quantity: updated.quantity,
    source: updated.source as ItemSource,
    reconciliationStatus: updated.reconciliationStatus as ItemReconciliationStatus,
    declaredQuantity: updated.declaredQuantity ?? null,
    bulkyItemType: updated.bulkyItemType ?? null,
    weightKg: updated.weightKg ?? null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    inspections: updated.inspections.map((insp) => ({
      id: insp.id,
      itemId: insp.itemId,
      checkpoint: insp.checkpoint as InspectionCheckpoint,
      quantity: insp.quantity,
      condition: insp.condition as ItemCondition,
      note: insp.note,
      inspectedAt: insp.inspectedAt.toISOString(),
      createdAt: insp.createdAt.toISOString(),
      updatedAt: insp.updatedAt.toISOString(),
    })),
  };
}

export async function deleteJobItem(
  itemId: string,
  actor: AuthPrincipal,
  options?: { idempotent?: boolean }
): Promise<void> {
  const existing = await prisma.item.findUnique({
    where: { id: itemId },
    include: { job: { include: { assignments: { select: { staffId: true } } } } },
  });
  if (!existing) {
    if (options?.idempotent) {
      return;
    }
    throw new JobMutationError(404, 'NOT_FOUND', `Item ${itemId} not found`);
  }
  assertJobOwnership(existing.job, actor);
  assertMutableJob(existing.job.status);
  await assertNoOpenIncident(existing.jobId);

  if (existing.source === ItemSource.BOOKING) {
    throw new JobMutationError(
      409,
      'BASELINE_ITEM_PROTECTED',
      'Đồ khách khai từ đơn đặt không được xóa cứng. Hãy đánh dấu thiếu (MISSING).'
    );
  }

  await prisma.item.delete({ where: { id: itemId } });
}

const VALID_CHECKPOINTS = new Set<string>(Object.values(InspectionCheckpoint));
const VALID_CONDITIONS = new Set<string>(Object.values(ItemCondition));
const VALID_EVIDENCE_TYPES = new Set<string>(Object.values(EvidenceType));

export async function upsertItemInspection(
  itemId: string,
  actor: AuthPrincipal,
  dto: InspectItemRequest,
  expectedJobId?: string
): Promise<ItemInspectionModel> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    include: { job: { include: { assignments: { select: { staffId: true } } } } },
  });
  if (!item) {
    throw new JobMutationError(404, 'NOT_FOUND', `Item ${itemId} not found`);
  }
  if (expectedJobId && item.jobId !== expectedJobId) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', `Item ${itemId} does not belong to job ${expectedJobId}`);
  }
  assertJobOwnership(item.job, actor);
  assertMutableJob(item.job.status);
  await assertNoOpenIncident(item.jobId);

  if (!VALID_CHECKPOINTS.has(dto.checkpoint)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', `Invalid checkpoint: ${dto.checkpoint}`);
  }
  if (!VALID_CONDITIONS.has(dto.condition)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', `Invalid condition: ${dto.condition}`);
  }
  const quantity = Number(dto.quantity ?? item.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Inspection quantity must be a positive integer');
  }

  const inspectedAt = dto.inspectedAt ? new Date(dto.inspectedAt) : new Date();
  const normalizedNote = dto.note ?? null;

  const existingInspection = await prisma.itemInspection.findUnique({
    where: {
      itemId_checkpoint: {
        itemId,
        checkpoint: dto.checkpoint,
      },
    },
  });

  if (
    existingInspection &&
    existingInspection.inspectedByStaffId &&
    existingInspection.inspectedByStaffId !== actor.id &&
    !dto.forceOverwrite
  ) {
    const hasDifference =
      existingInspection.condition !== dto.condition ||
      existingInspection.quantity !== quantity ||
      (existingInspection.note ?? null) !== normalizedNote;
    const isStaleBase =
      !dto.expectedUpdatedAt ||
      dto.expectedUpdatedAt !== existingInspection.updatedAt.toISOString();

    if (hasDifference && isStaleBase) {
      throw new JobMutationError(
        409,
        'OCC_CONFLICT',
        `Mục "${item.name}" (${dto.checkpoint}) đã được nhân viên khác kiểm định (${existingInspection.condition}, SL ${existingInspection.quantity}). Vui lòng chọn giữ bản của đồng đội hoặc ghi đè.`,
        true
      );
    }
  }

  const inspection = await prisma.itemInspection.upsert({
    where: {
      itemId_checkpoint: {
        itemId,
        checkpoint: dto.checkpoint,
      },
    },
    update: {
      inspectedByStaffId: actor.id,
      quantity,
      condition: dto.condition,
      note: normalizedNote,
      inspectedAt,
    },
    create: {
      itemId,
      inspectedByStaffId: actor.id,
      checkpoint: dto.checkpoint,
      quantity,
      condition: dto.condition,
      note: normalizedNote,
      inspectedAt,
    },
  });

  return {
    id: inspection.id,
    itemId: inspection.itemId,
    inspectedByStaffId: inspection.inspectedByStaffId,
    checkpoint: inspection.checkpoint as InspectionCheckpoint,
    quantity: inspection.quantity,
    condition: inspection.condition as ItemCondition,
    note: inspection.note,
    inspectedAt: inspection.inspectedAt.toISOString(),
    createdAt: inspection.createdAt.toISOString(),
    updatedAt: inspection.updatedAt.toISOString(),
  };
}

async function markFieldMediaAttached(storageKey: string): Promise<void> {
  const asset = await prisma.fieldMediaAsset.findUnique({
    where: { storageKey },
  });
  if (!asset) return;
  if (asset.status === 'PURGED') {
    throw new JobMutationError(
      410,
      'ATTACHMENT_EXPIRED',
      'Tệp ảnh đã hết hạn hoặc bị dọn khỏi bộ nhớ tạm. Vui lòng tải lại.'
    );
  }
  if (asset.status === 'PENDING') {
    await prisma.fieldMediaAsset.update({
      where: { id: asset.id },
      data: {
        status: 'ATTACHED',
        expiresAt: null,
      },
    });
  }
}

export async function attachJobEvidence(
  jobId: string,
  actor: AuthPrincipal,
  dto: AttachEvidenceRequest
): Promise<EvidenceModel> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { select: { staffId: true } } },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  assertMutableJob(job.status);
  await assertNoOpenIncident(jobId);

  if (!VALID_EVIDENCE_TYPES.has(dto.type)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', `Invalid evidence type: ${dto.type}`);
  }
  if (!dto.storageKey || !dto.mimeType) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'storageKey and mimeType are required');
  }
  const fileSize = Number(dto.fileSize);
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'fileSize must be > 0');
  }

  if (dto.itemId) {
    const item = await prisma.item.findUnique({ where: { id: dto.itemId } });
    if (!item || item.jobId !== jobId) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', `Item ${dto.itemId} does not belong to job ${jobId}`);
    }
  }

  await markFieldMediaAttached(dto.storageKey);

  const capturedAt = dto.capturedAt ? new Date(dto.capturedAt) : new Date();
  const evidenceData = {
    jobId,
    itemId: dto.itemId ?? null,
    capturedByStaffId: actor.id,
    type: dto.type,
    storageKey: dto.storageKey,
    mimeType: dto.mimeType,
    fileSize: BigInt(Math.round(fileSize)),
    capturedAt,
    latitude: dto.latitude ?? null,
    longitude: dto.longitude ?? null,
  };

  const evidence = dto.id
    ? await prisma.evidence.upsert({
        where: { id: dto.id },
        update: evidenceData,
        create: { id: dto.id, ...evidenceData },
      })
    : await prisma.evidence.create({ data: evidenceData });

  return mapEvidenceToModel(evidence);
}

/** Review or reject a job evidence for internal reconciliation without blocking job progress. */
export async function reviewJobEvidence(
  jobId: string,
  evidenceId: string,
  actor: AuthPrincipal,
  dto: ReviewEvidenceRequest
): Promise<EvidenceModel> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Only coordinators can review job evidence');
  }

  if (
    dto.status !== EvidenceReviewStatus.VERIFIED &&
    dto.status !== EvidenceReviewStatus.REJECTED
  ) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'status must be VERIFIED or REJECTED'
    );
  }

  const trimmedNote = typeof dto.reviewNote === 'string' ? dto.reviewNote.trim() : '';
  if (dto.status === EvidenceReviewStatus.REJECTED && !trimmedNote) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'reviewNote is required when rejecting evidence'
    );
  }

  const existing = await prisma.evidence.findUnique({
    where: { id: evidenceId },
  });
  if (!existing || existing.jobId !== jobId) {
    throw new JobMutationError(404, 'NOT_FOUND', `Evidence ${evidenceId} not found on job ${jobId}`);
  }

  const updated = await prisma.evidence.update({
    where: { id: evidenceId },
    data: {
      reviewStatus: dto.status,
      reviewNote: trimmedNote || null,
      reviewedByCoordinatorId: actor.id,
      reviewedAt: new Date(),
    },
  });

  jobLogger.info('Evidence reviewed', {
    jobId,
    evidenceId,
    reviewStatus: dto.status,
    coordinatorId: actor.id,
  });

  return mapEvidenceToModel(updated);
}

const NON_DELETABLE_EVIDENCE_JOB_STATUSES = new Set<JobStatus>([
  JobStatus.COMPLETED,
  JobStatus.CLIENT_CONFIRMED,
  JobStatus.CLOSED,
  JobStatus.ABANDONED,
]);

export async function deleteJobEvidence(
  jobId: string,
  evidenceId: string,
  actor: AuthPrincipal
): Promise<{ deleted: true; evidenceId: string }> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { select: { staffId: true } } },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  await assertNoOpenIncident(jobId);

  if (NON_DELETABLE_EVIDENCE_JOB_STATUSES.has(job.status as JobStatus)) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Không thể xóa ảnh khi công việc đã ở trạng thái ${job.status}.`
    );
  }

  const evidence = await prisma.evidence.findUnique({
    where: { id: evidenceId },
  });
  if (!evidence || evidence.jobId !== jobId) {
    throw new JobMutationError(404, 'NOT_FOUND', `Evidence ${evidenceId} not found`);
  }

  if (evidence.reviewStatus !== EvidenceReviewStatus.PENDING) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      'Ảnh đã được điều phối viên kiểm duyệt nên không thể xóa.'
    );
  }

  await prisma.evidence.delete({ where: { id: evidenceId } });

  jobLogger.info('Evidence deleted', {
    jobId,
    evidenceId,
    actorId: actor.id,
  });

  return { deleted: true, evidenceId };
}

function decodeSignatureBase64(input: string): { buffer: Buffer; mimeType: string; ext: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(input);
  const mimeType = match ? match[1] : 'image/png';
  const base64 = match ? match[2] : input;
  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Signature image payload is empty');
  }
  return { buffer, mimeType, ext };
}

export async function completeJobAtomic(
  jobId: string,
  actor: AuthPrincipal,
  dto: CompleteJobRequest,
  options?: { idempotentReplay?: boolean }
): Promise<CompleteJobResponse> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: JOB_FULL_INCLUDE,
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);
  await assertNoOpenIncident(jobId);

  // Idempotent replay support for sync retries
  if (
    options?.idempotentReplay &&
    job.status === JobStatus.COMPLETED &&
    job.completionReceipt
  ) {
    const mappedJob = mapJobToModel(job);
    return {
      job: mappedJob,
      completionReceipt: mappedJob.completionReceipt!,
    };
  }

  const transitionCheck = canTransitionJob(job.status as JobStatus, JobStatus.COMPLETED);
  if (!transitionCheck.allowed) {
    throw new JobMutationError(
      400,
      'INVALID_TRANSITION',
      transitionCheck.reason || 'Invalid transition to COMPLETED'
    );
  }

  if (dto.expectedVersion !== undefined && Number(dto.expectedVersion) !== job.version) {
    throw new JobMutationError(
      409,
      'OCC_CONFLICT',
      `OCC Conflict: Expected version ${dto.expectedVersion} does not match current version ${job.version}`,
      true
    );
  }

  await assertNoUnresolvedAdjustments(jobId);

  const dropoffPresence =
    (job.booking?.dropoffPresence as EndpointPresence | undefined) ?? EndpointPresence.CUSTOMER;
  const isUnattendedDropoff = dropoffPresence === EndpointPresence.UNATTENDED;

  const confirmedByName = (dto.confirmedByName || actor.displayName || '').trim();
  const signerName = (dto.signerName || '').trim();
  if (confirmedByName.length < 2) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'confirmedByName must be at least 2 characters');
  }
  if (!isUnattendedDropoff && signerName.length < 2) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'signerName must be at least 2 characters');
  }

  if (isUnattendedDropoff) {
    const deliveryEvidenceCount = await prisma.evidence.count({
      where: {
        jobId,
        type: { in: [EvidenceType.DELIVERY, EvidenceType.OTHER] },
      },
    });
    if (deliveryEvidenceCount < 1) {
      throw new JobMutationError(
        400,
        'VALIDATION_ERROR',
        'Bàn giao không tiếp xúc yêu cầu ít nhất 1 ảnh bằng chứng tại điểm giao.'
      );
    }
  }

  const storage = getStorage();
  let signatureStorageKey = dto.signatureStorageKey?.trim();
  let signatureMimeType = 'image/png';

  if (dto.signatureBase64) {
    const decoded = decodeSignatureBase64(dto.signatureBase64);
    signatureMimeType = decoded.mimeType;
    signatureStorageKey = `signatures/${jobId}/${crypto.randomUUID()}.${decoded.ext}`;
    await storage.put(signatureStorageKey, decoded.buffer, signatureMimeType);
  } else if (signatureStorageKey) {
    await markFieldMediaAttached(signatureStorageKey);
    const exists = await storage.exists(signatureStorageKey);
    if (!exists) {
      throw new JobMutationError(
        400,
        'VALIDATION_ERROR',
        `Signature file not found in storage: ${signatureStorageKey}`
      );
    }
  } else if (!isUnattendedDropoff) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Either signatureStorageKey or signatureBase64 is required'
    );
  }

  const confirmedAt = dto.confirmedAt ? new Date(dto.confirmedAt) : new Date();

  const updatedJob = await prisma.$transaction(async (tx) => {
    const receipt = await tx.completionReceipt.create({
      data: {
        jobId,
        confirmedByName,
        confirmedAt,
        note: dto.note?.trim() || null,
      },
    });

    if (signatureStorageKey) {
      await tx.signature.create({
        data: {
          receiptId: receipt.id,
          signerName: signerName || 'Đại diện/Khách hàng',
          storageKey: signatureStorageKey,
          mimeType: signatureMimeType,
          signedAt: confirmedAt,
        },
      });
    }

    return tx.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.COMPLETED,
        deliveryAt: confirmedAt,
        completedAt: confirmedAt,
        version: { increment: 1 },
      },
      include: JOB_FULL_INCLUDE,
    });
  });

  const mappedJob = mapJobToModel(updatedJob);
  jobLogger.info('Completed job atomically', {
    jobId,
    actorId: actor.id,
    version: mappedJob.version,
  });
  void notifyCoordinatorsOnJobProgress({
    jobId,
    bookingId: mappedJob.bookingId,
    status: mappedJob.status,
    version: mappedJob.version,
    notifyTitle: 'Nhân viên đã bàn giao xong',
    notifyBody: `${actor.displayName} đã hoàn tất công việc #${jobId.slice(0, 8)} và thu chữ ký khách.`,
  });
  return {
    job: mappedJob,
    completionReceipt: mappedJob.completionReceipt!,
  };
}

export async function confirmJobByCustomer(
  jobId: string,
  actor: AuthPrincipal
): Promise<{ status: JobStatus; version: number }> {
  if (actor.role !== 'customer') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ khách hàng mới có thể xác nhận hoàn tất đơn.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: { customerId: true, estimatedDurationMinutes: true, pickupPresence: true },
      },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  if (job.booking.customerId !== actor.id) {
    throw new JobMutationError(403, 'FORBIDDEN', 'Bạn không có quyền xác nhận đơn này.');
  }

  const check = canTransitionJob(job.status as JobStatus, JobStatus.CLIENT_CONFIRMED, {
    actorRole: 'CUSTOMER',
  });
  if (!check.allowed) {
    throw new JobMutationError(400, 'INVALID_TRANSITION', check.reason || 'Invalid transition');
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: JobStatus.CLIENT_CONFIRMED,
      version: { increment: 1 },
    },
  });

  jobLogger.info('Customer confirmed job', {
    jobId: updated.id,
    customerId: actor.id,
    version: updated.version,
  });

  void notifyCoordinatorsOnJobProgress({
    jobId: updated.id,
    bookingId: updated.bookingId,
    status: updated.status,
    version: updated.version,
    notifyTitle: 'Khách đã nghiệm thu hoàn tất',
    notifyBody: `Khách hàng đã xác nhận hoàn tất công việc #${updated.id.slice(0, 8)}. Có thể đóng đơn.`,
  });

  return { status: updated.status as JobStatus, version: updated.version };
}

export async function closeJobByCoordinator(
  jobId: string,
  actor: AuthPrincipal
): Promise<{ status: JobStatus; version: number }> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ điều phối viên mới có thể chốt đóng đơn.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: { customerId: true, estimatedDurationMinutes: true, pickupPresence: true },
      },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }

  const check = canTransitionJob(job.status as JobStatus, JobStatus.CLOSED, {
    actorRole: StaffRole.COORDINATOR,
  });
  if (!check.allowed) {
    throw new JobMutationError(400, 'INVALID_TRANSITION', check.reason || 'Invalid transition');
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: JobStatus.CLOSED,
      version: { increment: 1 },
    },
  });

  await syncStaffChatOnJobStatusChange({
    jobId: updated.id,
    customerId: job.booking.customerId,
    assignedStaffId: updated.assignedStaffId,
    newStatus: JobStatus.CLOSED,
  });

  jobLogger.info('Coordinator closed job', {
    jobId: updated.id,
    coordinatorId: actor.id,
    version: updated.version,
  });

  void notifyCoordinatorsOnJobProgress({
    jobId: updated.id,
    bookingId: updated.bookingId,
    status: updated.status,
    version: updated.version,
  });

  return { status: updated.status as JobStatus, version: updated.version };
}

export async function reopenJobByCoordinator(
  jobId: string,
  actor: AuthPrincipal,
  dto: { targetStatus?: JobStatus; reopenedReason: string }
): Promise<{ status: JobStatus; version: number }> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ điều phối viên mới có thể mở lại đơn.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: { customerId: true, estimatedDurationMinutes: true, pickupPresence: true },
      },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }

  const targetStatus = dto.targetStatus ?? JobStatus.IN_PROGRESS;
  const check = canTransitionJob(job.status as JobStatus, targetStatus, {
    actorRole: StaffRole.COORDINATOR,
    reopenedReason: dto.reopenedReason,
  });
  if (!check.allowed) {
    throw new JobMutationError(400, 'INVALID_TRANSITION', check.reason || 'Invalid transition');
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: targetStatus,
      reopenedReason: dto.reopenedReason.trim(),
      reopenedAt: new Date(),
      version: { increment: 1 },
    },
  });

  await syncStaffChatOnJobStatusChange({
    jobId: updated.id,
    customerId: job.booking.customerId,
    assignedStaffId: updated.assignedStaffId,
    newStatus: targetStatus,
    reopened: true,
  });

  jobLogger.info('Coordinator reopened job', {
    jobId: updated.id,
    to: targetStatus,
    coordinatorId: actor.id,
    version: updated.version,
  });

  void notifyCoordinatorsOnJobProgress({
    jobId: updated.id,
    bookingId: updated.bookingId,
    status: updated.status,
    version: updated.version,
  });

  return { status: updated.status as JobStatus, version: updated.version };
}

export async function autoConfirmExpiredCompletedJobs(
  now = new Date(),
  timeoutHours = ENV.JOB_AUTO_CONFIRM_HOURS
): Promise<number> {
  const cutoff = new Date(now.getTime() - timeoutHours * 60 * 60 * 1000);
  const expiredJobs = await prisma.job.findMany({
    where: {
      status: JobStatus.COMPLETED,
      disputes: {
        none: {
          status: { in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW] },
        },
      },
      OR: [
        { completedAt: { lte: cutoff } },
        { completedAt: null, updatedAt: { lte: cutoff } },
      ],
    },
    select: { id: true },
  });

  let confirmedCount = 0;
  for (const job of expiredJobs) {
    const res = await prisma.job.updateMany({
      where: { id: job.id, status: JobStatus.COMPLETED },
      data: {
        status: JobStatus.CLIENT_CONFIRMED,
        version: { increment: 1 },
      },
    });
    confirmedCount += res.count;
  }
  return confirmedCount;
}

export async function reportJobIncident(
  jobId: string,
  actor: AuthPrincipal,
  dto: { reason: string; note?: string | null }
): Promise<JobIncidentModel> {
  const reason = typeof dto.reason === 'string' ? dto.reason.trim() : '';
  const note = typeof dto.note === 'string' && dto.note.trim().length > 0 ? dto.note.trim() : null;

  if (reason.length < 3) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Lý do sự cố phải có ít nhất 3 ký tự.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: { select: { id: true, assignedCoordinatorId: true, pickupAddress: true, dropoffAddress: true } },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  if (
    job.status === JobStatus.COMPLETED ||
    job.status === JobStatus.CLIENT_CONFIRMED ||
    job.status === JobStatus.CLOSED ||
    job.status === JobStatus.ABANDONED
  ) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Không thể báo cáo sự cố khi chuyến đã ở trạng thái ${job.status}.`
    );
  }

  const existingOpen = await prisma.jobIncident.findFirst({
    where: { jobId, status: JobIncidentStatus.OPEN },
    select: { id: true },
  });
  if (existingOpen) {
    throw new JobMutationError(
      409,
      'INCIDENT_ALREADY_OPEN',
      'Chuyến này đã có báo cáo sự cố đang chờ điều phối viên xử lý.'
    );
  }

  const incident = await prisma.jobIncident.create({
    data: {
      jobId,
      reportedByStaffId: actor.id,
      reason,
      note,
      status: JobIncidentStatus.OPEN,
    },
    include: {
      reportedByStaff: { select: { displayName: true } },
    },
  });

  try {
    const coordinators = job.booking.assignedCoordinatorId
      ? [{ id: job.booking.assignedCoordinatorId }]
      : await prisma.staff.findMany({
          where: { role: StaffRole.COORDINATOR, status: StaffStatus.ACTIVE },
          select: { id: true },
        });
    await Promise.all(
      coordinators.map((coord) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId: coord.id,
          type: NotificationType.JOB_INCIDENT_REPORTED,
          title: `Sự cố ngoài hiện trường (#${job.booking.id.slice(0, 8)})`,
          body: `${actor.displayName}: ${reason}${note ? ` — ${note}` : ''}`,
          data: { jobId: job.id, incidentId: incident.id, reason },
        })
      )
    );
  } catch (notifyErr) {
    jobLogger.warn('Failed to dispatch incident notification to coordinators', {
      jobId: job.id,
      incidentId: incident.id,
      error: (notifyErr as Error).message,
    });
  }

  jobLogger.info('Job incident reported', {
    jobId: job.id,
    incidentId: incident.id,
    reportedByStaffId: actor.id,
    reason,
  });

  return mapIncidentToModel(incident);
}

export async function listJobIncidents(
  jobId: string,
  actor: AuthPrincipal
): Promise<JobIncidentModel[]> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { select: { staffId: true } } },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const incidents = await prisma.jobIncident.findMany({
    where: { jobId },
    include: { reportedByStaff: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return incidents.map(mapIncidentToModel);
}

export async function listStaffIncidents(staffId: string): Promise<JobIncidentModel[]> {
  const incidents = await prisma.jobIncident.findMany({
    where: {
      OR: [
        { reportedByStaffId: staffId },
        { job: { assignments: { some: { staffId } } } },
      ],
    },
    include: { reportedByStaff: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return incidents.map(mapIncidentToModel);
}
