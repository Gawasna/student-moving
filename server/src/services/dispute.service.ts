import {
  AuthPrincipal,
  DisputeCategory,
  DisputeStatus,
  JobDisputeModel,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  StaffRole,
  StaffStatus,
  canTransitionJob,
  CreateJobDisputeRequest,
  ResolveJobDisputeRequest,
  FinalizeDisputedJobRequest,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { createLogger } from '../utils/logger';
import { JobMutationError } from './job-mutation.service';
import { syncStaffChatOnJobStatusChange } from './chat.service';
import { createAndDispatchNotification } from './notification.service';

const disputeLogger = createLogger('DisputeService');

const VALID_DISPUTE_CATEGORIES = new Set<string>(Object.values(DisputeCategory));
const VALID_RESOLVE_STATUSES = new Set<string>([
  DisputeStatus.UNDER_REVIEW,
  DisputeStatus.RESOLVED_COMPENSATED,
  DisputeStatus.RESOLVED_NO_COMPENSATION,
  DisputeStatus.REJECTED,
]);
const TERMINAL_DISPUTE_STATUSES = new Set<string>([
  DisputeStatus.RESOLVED_COMPENSATED,
  DisputeStatus.RESOLVED_NO_COMPENSATION,
  DisputeStatus.REJECTED,
]);

export function mapDisputeToModel(dispute: any): JobDisputeModel {
  return {
    id: dispute.id,
    jobId: dispute.jobId,
    reportedByCustomerId: dispute.reportedByCustomerId,
    reportedByCustomerName: dispute.reportedByCustomer?.displayName ?? undefined,
    stageAtReport: dispute.stageAtReport as JobStatus,
    category: dispute.category as DisputeCategory,
    itemId: dispute.itemId ?? null,
    itemName: dispute.item?.name ?? null,
    evidenceIds: Array.isArray(dispute.evidenceIds) ? dispute.evidenceIds : [],
    title: dispute.title,
    description: dispute.description,
    claimedAmount: Number(dispute.claimedAmount ?? 0),
    approvedCompensationAmount:
      dispute.approvedCompensationAmount != null
        ? Number(dispute.approvedCompensationAmount)
        : null,
    status: dispute.status as DisputeStatus,
    resolutionNote: dispute.resolutionNote ?? null,
    resolvedByCoordinatorId: dispute.resolvedByCoordinatorId ?? null,
    resolvedByCoordinatorName: dispute.resolvedByCoordinator?.displayName ?? null,
    resolvedAt: dispute.resolvedAt ? new Date(dispute.resolvedAt).toISOString() : null,
    createdAt: new Date(dispute.createdAt).toISOString(),
    updatedAt: new Date(dispute.updatedAt).toISOString(),
  };
}

export async function listJobDisputes(
  jobId: string,
  actor: AuthPrincipal
): Promise<JobDisputeModel[]> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: { select: { customerId: true } },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }

  if (actor.role === 'customer' && job.booking.customerId !== actor.id) {
    throw new JobMutationError(403, 'FORBIDDEN', 'Bạn không có quyền xem khiếu nại của đơn này.');
  }
  if (actor.role === 'staff') {
    const isAssigned =
      job.assignedStaffId === actor.id ||
      job.assignments.some((a) => a.staffId === actor.id);
    if (!isAssigned) {
      throw new JobMutationError(403, 'FORBIDDEN', 'Bạn không được phân công vào chuyến này.');
    }
  }

  const disputes = await prisma.jobDispute.findMany({
    where: { jobId },
    include: {
      reportedByCustomer: { select: { displayName: true } },
      item: { select: { name: true } },
      resolvedByCoordinator: { select: { displayName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return disputes.map(mapDisputeToModel);
}

export async function createJobDispute(
  jobId: string,
  actor: AuthPrincipal,
  dto: Partial<CreateJobDisputeRequest>
): Promise<{ dispute: JobDisputeModel; jobStatus: JobStatus; version: number }> {
  if (actor.role !== 'customer') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ khách hàng mới có thể gửi khiếu nại nghiệm thu.');
  }

  const category = dto.category;
  if (!category || !VALID_DISPUTE_CATEGORIES.has(category)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Danh mục khiếu nại không hợp lệ.');
  }

  const title = dto.title?.trim() ?? '';
  if (title.length < 3 || title.length > 160) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Tiêu đề khiếu nại phải từ 3 đến 160 ký tự.');
  }

  const description = dto.description?.trim() ?? '';
  if (description.length < 5) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Mô tả chi tiết khiếu nại phải có ít nhất 5 ký tự.');
  }

  const claimedAmount =
    dto.claimedAmount != null ? Math.round(Number(dto.claimedAmount)) : 0;
  if (!Number.isFinite(claimedAmount) || claimedAmount < 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Số tiền yêu cầu bồi thường không hợp lệ.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: {
          id: true,
          customerId: true,
          assignedCoordinatorId: true,
        },
      },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  if (job.booking.customerId !== actor.id) {
    throw new JobMutationError(403, 'FORBIDDEN', 'Bạn không có quyền khiếu nại đơn này.');
  }

  if (job.status !== JobStatus.COMPLETED && job.status !== JobStatus.DISPUTED) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Chỉ có thể mở khiếu nại khi chuyến đang chờ nghiệm thu (COMPLETED), hiện tại là ${job.status}.`
    );
  }

  if (job.status === JobStatus.COMPLETED) {
    const check = canTransitionJob(JobStatus.COMPLETED, JobStatus.DISPUTED, {
      actorRole: 'CUSTOMER',
    });
    if (!check.allowed) {
      throw new JobMutationError(400, 'INVALID_TRANSITION', check.reason || 'Invalid transition');
    }
  }

  const itemId = dto.itemId?.trim() || null;
  if (itemId) {
    const item = await prisma.item.findFirst({
      where: { id: itemId, jobId },
      select: { id: true },
    });
    if (!item) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'Món đồ được chọn không thuộc chuyến hàng này.');
    }
  }

  const evidenceIds = Array.isArray(dto.evidenceIds)
    ? Array.from(new Set(dto.evidenceIds.map((id) => id.trim()).filter(Boolean)))
    : [];
  if (evidenceIds.length > 0) {
    const count = await prisma.evidence.count({
      where: { id: { in: evidenceIds }, jobId },
    });
    if (count !== evidenceIds.length) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'Một hoặc nhiều bằng chứng không thuộc chuyến hàng này.');
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.jobDispute.create({
      data: {
        jobId,
        reportedByCustomerId: actor.id,
        stageAtReport: job.status,
        category,
        itemId,
        evidenceIds,
        title,
        description,
        claimedAmount,
        status: DisputeStatus.OPEN,
      },
      include: {
        reportedByCustomer: { select: { displayName: true } },
        item: { select: { name: true } },
        resolvedByCoordinator: { select: { displayName: true } },
      },
    });

    let nextStatus = job.status as JobStatus;
    let nextVersion = job.version;
    if (job.status === JobStatus.COMPLETED) {
      const updatedJob = await tx.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.DISPUTED,
          version: { increment: 1 },
        },
        select: { status: true, version: true },
      });
      nextStatus = updatedJob.status as JobStatus;
      nextVersion = updatedJob.version;
    }

    return { created, nextStatus, nextVersion };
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
          type: NotificationType.JOB_DISPUTE_OPENED,
          title: `Khiếu nại nghiệm thu (#${job.booking.id.slice(0, 8)})`,
          body: `${actor.displayName}: ${title}`,
          data: { jobId, disputeId: result.created.id, category },
        })
      )
    );
  } catch (notifyErr) {
    disputeLogger.warn('Failed to notify coordinators about new dispute', {
      jobId,
      disputeId: result.created.id,
      error: (notifyErr as Error).message,
    });
  }

  disputeLogger.info('Customer opened job dispute', {
    jobId,
    disputeId: result.created.id,
    customerId: actor.id,
    category,
    claimedAmount,
  });

  return {
    dispute: mapDisputeToModel(result.created),
    jobStatus: result.nextStatus,
    version: result.nextVersion,
  };
}

export async function resolveJobDispute(
  jobId: string,
  disputeId: string,
  actor: AuthPrincipal,
  dto: Partial<ResolveJobDisputeRequest>
): Promise<JobDisputeModel> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ điều phối viên mới có quyền xử lý khiếu nại.');
  }

  const nextStatus = dto.status;
  if (!nextStatus || !VALID_RESOLVE_STATUSES.has(nextStatus)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Trạng thái xử lý khiếu nại không hợp lệ.');
  }

  const existing = await prisma.jobDispute.findFirst({
    where: { id: disputeId, jobId },
    include: {
      job: {
        include: {
          booking: { select: { id: true, customerId: true } },
        },
      },
    },
  });
  if (!existing) {
    throw new JobMutationError(404, 'NOT_FOUND', 'Không tìm thấy khiếu nại.');
  }

  const resolutionNote = dto.resolutionNote?.trim() ?? null;
  const isTerminal = TERMINAL_DISPUTE_STATUSES.has(nextStatus);
  if (isTerminal && (!resolutionNote || resolutionNote.length < 5)) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Vui lòng nhập ghi chú kết luận xử lý (tối thiểu 5 ký tự).'
    );
  }

  let approvedCompensationAmount: number | null = existing.approvedCompensationAmount ?? null;
  if (nextStatus === DisputeStatus.RESOLVED_COMPENSATED) {
    const rawAmount = dto.approvedCompensationAmount;
    if (rawAmount == null || !Number.isFinite(Number(rawAmount)) || Number(rawAmount) < 0) {
      throw new JobMutationError(
        400,
        'VALIDATION_ERROR',
        'Số tiền bồi thường được duyệt phải lớn hơn hoặc bằng 0.'
      );
    }
    approvedCompensationAmount = Math.round(Number(rawAmount));
  } else if (
    nextStatus === DisputeStatus.RESOLVED_NO_COMPENSATION ||
    nextStatus === DisputeStatus.REJECTED
  ) {
    approvedCompensationAmount = 0;
  }

  const updated = await prisma.jobDispute.update({
    where: { id: disputeId },
    data: {
      status: nextStatus,
      approvedCompensationAmount,
      resolutionNote,
      resolvedByCoordinatorId: isTerminal ? actor.id : null,
      resolvedAt: isTerminal ? new Date() : null,
    },
    include: {
      reportedByCustomer: { select: { displayName: true } },
      item: { select: { name: true } },
      resolvedByCoordinator: { select: { displayName: true } },
    },
  });

  if (isTerminal) {
    try {
      await createAndDispatchNotification({
        recipientType: NotificationRecipientType.CUSTOMER,
        recipientId: existing.job.booking.customerId,
        type: NotificationType.JOB_DISPUTE_RESOLVED,
        title: `Kết quả xử lý khiếu nại (#${existing.job.booking.id.slice(0, 8)})`,
        body:
          nextStatus === DisputeStatus.RESOLVED_COMPENSATED
            ? `Đã duyệt bồi thường ${approvedCompensationAmount?.toLocaleString('vi-VN')}đ: ${resolutionNote}`
            : `Đã cập nhật kết quả xử lý: ${resolutionNote}`,
        data: {
          jobId,
          disputeId,
          status: nextStatus,
          approvedCompensationAmount,
        },
      });
    } catch (notifyErr) {
      disputeLogger.warn('Failed to notify customer about resolved dispute', {
        jobId,
        disputeId,
        error: (notifyErr as Error).message,
      });
    }
  }

  return mapDisputeToModel(updated);
}

export async function finalizeDisputedJob(
  jobId: string,
  actor: AuthPrincipal,
  dto: Partial<FinalizeDisputedJobRequest>
): Promise<{ status: JobStatus; version: number }> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ điều phối viên mới có thể chốt đơn khiếu nại.');
  }

  const targetStatus = dto.targetStatus;
  if (!targetStatus) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Thiếu trạng thái đích cần chuyển.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: { select: { customerId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }

  const check = canTransitionJob(job.status as JobStatus, targetStatus, {
    actorRole: StaffRole.COORDINATOR,
  });
  if (!check.allowed) {
    throw new JobMutationError(400, 'INVALID_TRANSITION', check.reason || 'Invalid transition');
  }

  const unresolvedCount = await prisma.jobDispute.count({
    where: {
      jobId,
      status: { in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW] },
    },
  });
  if (unresolvedCount > 0) {
    throw new JobMutationError(
      409,
      'DISPUTES_STILL_OPEN',
      `Vẫn còn ${unresolvedCount} khiếu nại chưa được xử lý xong.`
    );
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: targetStatus,
      version: { increment: 1 },
    },
  });

  await syncStaffChatOnJobStatusChange({
    jobId: updated.id,
    customerId: job.booking.customerId,
    assignedStaffId: updated.assignedStaffId,
    newStatus: targetStatus,
    reopened: targetStatus === JobStatus.IN_PROGRESS,
  });

  disputeLogger.info('Coordinator finalized disputed job', {
    jobId: updated.id,
    to: targetStatus,
    coordinatorId: actor.id,
    note: dto.note?.trim() || undefined,
  });

  return { status: updated.status as JobStatus, version: updated.version };
}
