import {
  AdjustmentReporter,
  AuthPrincipal,
  CoordinatorResolveAdjustmentRequest,
  CreatePriceAdjustmentRequest,
  CustomerConfirmationMethod,
  CustomerRespondAdjustmentRequest,
  EconomyBulkyItemInput,
  EconomyCostCategory,
  EconomyQuoteBreakdown,
  EconomySettlementSummary,
  JobAdjustmentsResponse,
  NotificationRecipientType,
  NotificationType,
  PriceAdjustmentModel,
  PriceAdjustmentStatus,
  StaffConfirmAdjustmentOnDeviceRequest,
  SuggestedBulkyAdjustment,
  UpdatePriceAdjustmentRequest,
  calculateEconomySettlement,
  suggestBulkyItemAdjustments,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { createAndDispatchNotification } from './notification.service';
import { postBookingEventToCustomerChat } from './chat.service';
import { JobMutationError, assertJobOwnership } from './job-mutation.service';

async function notifyCoordinatorsForAdjustment(params: {
  jobId: string;
  bookingId: string;
  title: string;
  body: string;
}): Promise<void> {
  const { jobId, bookingId, title, body } = params;
  realtimeHub.emitToCoordinators('coordinator:job_updated', {
    jobId,
    bookingId,
    event: 'PRICE_ADJUSTMENT_PENDING',
    updatedAt: new Date().toISOString(),
  });
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { assignedCoordinatorId: true },
    });
    const targets = booking?.assignedCoordinatorId
      ? [booking.assignedCoordinatorId]
      : realtimeHub.getOnlineCoordinatorIds();
    await Promise.all(
      targets.map((recipientId) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId,
          type: NotificationType.ROOM_OFFER,
          title,
          body,
          data: { jobId, bookingId, event: 'PRICE_ADJUSTMENT_PENDING' },
        })
      )
    );
  } catch {
    // Non-blocking notification failure
  }
}

async function notifyStaffOnAdjustmentResolved(params: {
  jobId: string;
  bookingId: string;
  status: PriceAdjustmentStatus;
  amountVnd: number;
}): Promise<void> {
  const { jobId, bookingId, status, amountVnd } = params;
  realtimeHub.emitToCoordinators('coordinator:job_updated', {
    jobId,
    bookingId,
    event: 'PRICE_ADJUSTMENT_RESOLVED',
    updatedAt: new Date().toISOString(),
  });
  try {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: {
        assignedStaffId: true,
        assignments: { select: { staffId: true } },
      },
    });
    if (!job) return;
    const staffIds = Array.from(
      new Set([
        ...(job.assignedStaffId ? [job.assignedStaffId] : []),
        ...job.assignments.map((a) => a.staffId),
      ])
    );
    const label = status === PriceAdjustmentStatus.APPROVED ? 'đã được duyệt' : 'đã bị từ chối';
    await Promise.all(
      staffIds.map((staffId) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId: staffId,
          type: NotificationType.ROOM_OFFER,
          title: `Điều chỉnh giá ${label}`,
          body: `Khoản điều chỉnh ${amountVnd.toLocaleString('vi-VN')}đ cho đơn #${jobId.slice(0, 8)} ${label}.`,
          data: { jobId, bookingId, status },
        })
      )
    );
  } catch {
    // Non-blocking notification failure
  }
}

const VALID_CATEGORIES = new Set<string>([
  'TRANSPORT',
  'LABOR',
  'BULKY_ITEM',
  'FRICTION',
  'OTHER',
]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapPriceAdjustmentToModel(adj: any): PriceAdjustmentModel {
  return {
    id: adj.id,
    jobId: adj.jobId,
    bookingId: adj.bookingId,
    sourceItemId: adj.sourceItemId ?? null,
    category: adj.category as EconomyCostCategory,
    amountVnd: adj.amountVnd,
    reason: adj.reason,
    isAutoSuggested: Boolean(adj.isAutoSuggested),
    reportedBy: adj.reportedBy as AdjustmentReporter,
    createdByStaffId: adj.createdByStaffId ?? null,
    status: adj.status as PriceAdjustmentStatus,
    customerConfirmedAt: adj.customerConfirmedAt ? adj.customerConfirmedAt.toISOString() : null,
    customerConfirmationMethod: adj.customerConfirmationMethod ?? null,
    customerNote: adj.customerNote ?? null,
    resolvedByCoordinatorId: adj.resolvedByCoordinatorId ?? null,
    resolvedAt: adj.resolvedAt ? adj.resolvedAt.toISOString() : null,
    createdAt: adj.createdAt.toISOString(),
    updatedAt: adj.updatedAt.toISOString(),
  };
}

export function buildSettlementFromBooking(
  booking: {
    quoteBreakdown?: unknown;
    pricingVersion?: string | null;
    finalPrice?: number | null;
    estimatedPrice?: number | null;
  },
  adjustments: PriceAdjustmentModel[]
): EconomySettlementSummary | null {
  const breakdown = booking.quoteBreakdown as EconomyQuoteBreakdown | null | undefined;
  const approvedAdjustments = adjustments.filter(
    (adj) => adj.status === PriceAdjustmentStatus.APPROVED
  );

  // Use baseTotalVnd from quoteBreakdown as locked base; fallback to finalPrice/estimatedPrice if no breakdown
  const baseTotalVnd =
    breakdown?.baseTotalVnd ?? booking.finalPrice ?? booking.estimatedPrice ?? null;
  if (baseTotalVnd == null) {
    return null;
  }

  const lockedBreakdown = breakdown ?? {
    pricingVersion: booking.pricingVersion ?? 'economy-v1',
    subtotals: {
      transportVnd: baseTotalVnd,
      laborVnd: 0,
      bulkyItemsVnd: 0,
      frictionVnd: 0,
    },
    baseTotalVnd,
  };

  const summary = calculateEconomySettlement(
    lockedBreakdown,
    approvedAdjustments.map((adj) => ({
      id: adj.id,
      category: adj.category,
      amountVnd: adj.amountVnd,
      reason: adj.reason,
      reportedBy: adj.reportedBy,
      createdByStaffId: adj.createdByStaffId ?? '',
      createdAt: adj.createdAt,
    }))
  );

  return {
    ...summary,
    // Keep all adjustments in summary or only approved? EconomySettlementSummary.adjustments lists reconciled items
    adjustments: summary.adjustments,
  };
}

async function recalculateBookingFinalPrice(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  bookingId: string
): Promise<EconomySettlementSummary | null> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: {
      priceAdjustments: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!booking) return null;

  const mapped = booking.priceAdjustments.map(mapPriceAdjustmentToModel);
  const settlement = buildSettlementFromBooking(booking, mapped);
  if (settlement) {
    await tx.booking.update({
      where: { id: booking.id },
      data: { finalPrice: settlement.finalTotalVnd },
    });
  }
  return settlement;
}

async function notifyCustomerForAdjustment(params: {
  customerId: string;
  jobId: string;
  bookingId: string;
  title: string;
  body: string;
}): Promise<void> {
  const { customerId, jobId, bookingId, title, body } = params;
  try {
    await Promise.all([
      createAndDispatchNotification({
        recipientType: NotificationRecipientType.CUSTOMER,
        recipientId: customerId,
        type: NotificationType.ROOM_OFFER,
        title,
        body,
        data: { jobId, bookingId, event: 'PRICE_ADJUSTMENT_UPDATED' },
      }),
      postBookingEventToCustomerChat({
        customerId,
        bookingId,
        summaryText: `${title}: ${body}`,
      }),
    ]);
  } catch {
    // Non-blocking notification failure
  }
}

export async function getJobAdjustments(
  jobId: string,
  actor: AuthPrincipal
): Promise<JobAdjustmentsResponse> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      assignments: { select: { staffId: true } },
      booking: true,
      priceAdjustments: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const adjustments = job.priceAdjustments.map(mapPriceAdjustmentToModel);
  const settlement = buildSettlementFromBooking(job.booking, adjustments);
  return { adjustments, settlement };
}

export async function suggestJobPriceAdjustments(
  jobId: string,
  actor: AuthPrincipal
): Promise<SuggestedBulkyAdjustment[]> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      assignments: { select: { staffId: true } },
      booking: { select: { bulkyItems: true } },
      items: true,
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const declared = (job.booking.bulkyItems as EconomyBulkyItemInput[] | null) ?? [];
  return suggestBulkyItemAdjustments(
    declared,
    job.items.map((item) => ({
      id: item.id,
      bulkyItemType: item.bulkyItemType,
      quantity: item.quantity,
      reconciliationStatus: item.reconciliationStatus,
    }))
  );
}

export async function createJobPriceAdjustment(
  jobId: string,
  actor: AuthPrincipal,
  dto: CreatePriceAdjustmentRequest
): Promise<JobAdjustmentsResponse> {
  if (!VALID_CATEGORIES.has(dto.category)) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', `Invalid adjustment category: ${dto.category}`);
  }
  const amountVnd = Math.round(Number(dto.amountVnd));
  if (!Number.isFinite(amountVnd) || amountVnd === 0) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'amountVnd must be a non-zero integer');
  }
  const reason = typeof dto.reason === 'string' ? dto.reason.trim() : '';
  if (reason.length < 3) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'reason must be at least 3 characters');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      assignments: { select: { staffId: true } },
      booking: true,
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const isCoordinator = actor.role === 'coordinator';
  const reportedBy: AdjustmentReporter = isCoordinator ? 'COORDINATOR' : 'STAFF';

  const allowedInitial = new Set<PriceAdjustmentStatus>([
    PriceAdjustmentStatus.DRAFT,
    PriceAdjustmentStatus.PENDING_CUSTOMER,
    PriceAdjustmentStatus.PENDING_COORDINATOR,
  ]);
  const initialStatus =
    dto.targetStatus && allowedInitial.has(dto.targetStatus)
      ? dto.targetStatus
      : isCoordinator
        ? PriceAdjustmentStatus.PENDING_CUSTOMER
        : PriceAdjustmentStatus.PENDING_COORDINATOR;

  await prisma.priceAdjustment.create({
    data: {
      jobId: job.id,
      bookingId: job.bookingId,
      sourceItemId: dto.sourceItemId ?? null,
      category: dto.category,
      amountVnd,
      reason,
      isAutoSuggested: Boolean(dto.isAutoSuggested),
      reportedBy,
      createdByStaffId: actor.id,
      status: initialStatus,
    },
  });

  if (initialStatus !== PriceAdjustmentStatus.DRAFT) {
    const coordTitle =
      initialStatus === PriceAdjustmentStatus.PENDING_COORDINATOR
        ? 'Khoản điều chỉnh giá chờ duyệt'
        : 'Khoản điều chỉnh giá mới từ hiện trường';
    void notifyCoordinatorsForAdjustment({
      jobId: job.id,
      bookingId: job.bookingId,
      title: coordTitle,
      body: `${actor.displayName} vừa tạo điều chỉnh ${amountVnd.toLocaleString('vi-VN')}đ (${reason}) cho đơn #${job.id.slice(0, 8)}.`,
    });
  }

  if (initialStatus === PriceAdjustmentStatus.PENDING_CUSTOMER) {
    void notifyCustomerForAdjustment({
      customerId: job.booking.customerId,
      jobId: job.id,
      bookingId: job.bookingId,
      title: 'Khoản điều chỉnh giá mới cần xác nhận',
      body: `Nhân viên báo điều chỉnh ${amountVnd > 0 ? '+' : ''}${amountVnd.toLocaleString('vi-VN')}đ (${reason}). Vui lòng kiểm tra ở mục Nghiệm thu / Điều chỉnh giá.`,
    });
  }

  return getJobAdjustments(jobId, actor);
}

export async function updateJobPriceAdjustment(
  jobId: string,
  adjustmentId: string,
  actor: AuthPrincipal,
  dto: UpdatePriceAdjustmentRequest
): Promise<JobAdjustmentsResponse> {
  const existing = await prisma.priceAdjustment.findUnique({
    where: { id: adjustmentId },
    include: {
      job: {
        include: {
          assignments: { select: { staffId: true } },
          booking: { select: { id: true, customerId: true } },
        },
      },
    },
  });
  if (!existing || existing.jobId !== jobId) {
    throw new JobMutationError(404, 'NOT_FOUND', `Adjustment ${adjustmentId} not found`);
  }
  assertJobOwnership(existing.job, actor);

  if (existing.status === PriceAdjustmentStatus.APPROVED || existing.status === PriceAdjustmentStatus.REJECTED) {
    throw new JobMutationError(409, 'STATE_TRANSITION_ERROR', 'Cannot edit finalized adjustment');
  }

  const data: Record<string, unknown> = {};
  if (dto.category !== undefined) {
    if (!VALID_CATEGORIES.has(dto.category)) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', `Invalid category: ${dto.category}`);
    }
    data.category = dto.category;
  }
  if (dto.amountVnd !== undefined) {
    const amt = Math.round(Number(dto.amountVnd));
    if (!Number.isFinite(amt) || amt === 0) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'amountVnd must be non-zero');
    }
    data.amountVnd = amt;
  }
  if (dto.reason !== undefined) {
    const trimmed = dto.reason.trim();
    if (trimmed.length < 3) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'reason must be at least 3 characters');
    }
    data.reason = trimmed;
  }
  if (dto.status !== undefined) {
    if (
      actor.role !== 'coordinator' &&
      (dto.status === PriceAdjustmentStatus.APPROVED ||
        dto.status === PriceAdjustmentStatus.REJECTED ||
        dto.status === PriceAdjustmentStatus.DISPUTED)
    ) {
      throw new JobMutationError(
        403,
        'FORBIDDEN',
        'Nhân viên hiện trường không thể tự duyệt, từ chối hoặc mở tranh chấp điều chỉnh giá.'
      );
    }
    data.status = dto.status;
  }

  const updated = await prisma.priceAdjustment.update({
    where: { id: adjustmentId },
    data,
  });

  if (updated.status !== PriceAdjustmentStatus.DRAFT) {
    void notifyCoordinatorsForAdjustment({
      jobId: existing.jobId,
      bookingId: existing.job.booking.id,
      title:
        updated.status === PriceAdjustmentStatus.PENDING_COORDINATOR
          ? 'Khoản điều chỉnh giá chờ duyệt'
          : 'Cập nhật điều chỉnh giá đơn hàng',
      body: `${actor.displayName} vừa cập nhật khoản điều chỉnh ${updated.amountVnd.toLocaleString('vi-VN')}đ (${updated.reason}).`,
    });
  }

  if (updated.status === PriceAdjustmentStatus.PENDING_CUSTOMER) {
    void notifyCustomerForAdjustment({
      customerId: existing.job.booking.customerId,
      jobId: existing.jobId,
      bookingId: existing.job.booking.id,
      title: 'Khoản điều chỉnh giá cần xác nhận',
      body: `Khoản điều chỉnh ${updated.amountVnd > 0 ? '+' : ''}${updated.amountVnd.toLocaleString('vi-VN')}đ (${updated.reason}) đã được gửi tới bạn.`,
    });
  }

  return getJobAdjustments(jobId, actor);
}

export async function staffConfirmAdjustmentOnDevice(
  jobId: string,
  adjustmentId: string,
  actor: AuthPrincipal,
  dto: StaffConfirmAdjustmentOnDeviceRequest
): Promise<JobAdjustmentsResponse> {
  const existing = await prisma.priceAdjustment.findUnique({
    where: { id: adjustmentId },
    include: {
      job: {
        include: {
          assignments: { select: { staffId: true } },
          booking: { select: { id: true, customerId: true } },
        },
      },
    },
  });
  if (!existing || existing.jobId !== jobId) {
    throw new JobMutationError(404, 'NOT_FOUND', `Adjustment ${adjustmentId} not found`);
  }
  assertJobOwnership(existing.job, actor);

  if (
    existing.status === PriceAdjustmentStatus.APPROVED ||
    existing.status === PriceAdjustmentStatus.REJECTED
  ) {
    throw new JobMutationError(409, 'STATE_TRANSITION_ERROR', 'Adjustment is already finalized');
  }

  const signer = dto.signerName?.trim();
  const noteParts = [signer ? `Khách xác nhận tại chỗ (${signer})` : 'Khách xác nhận trên app Staff'];
  if (dto.note?.trim()) {
    noteParts.push(dto.note.trim());
  }

  await prisma.priceAdjustment.update({
    where: { id: adjustmentId },
    data: {
      status: PriceAdjustmentStatus.PENDING_COORDINATOR,
      customerConfirmedAt: new Date(),
      customerConfirmationMethod: CustomerConfirmationMethod.STAFF_DEVICE_SIGN,
      customerNote: noteParts.join(' — '),
    },
  });

  void notifyCoordinatorsForAdjustment({
    jobId: existing.jobId,
    bookingId: existing.bookingId,
    title: 'Điều chỉnh giá chờ duyệt',
    body: `Khách đã xác nhận trên máy Staff khoản điều chỉnh ${existing.amountVnd.toLocaleString('vi-VN')}đ cho đơn #${existing.jobId.slice(0, 8)}.`,
  });

  return getJobAdjustments(jobId, actor);
}

export async function customerRespondAdjustment(
  bookingId: string,
  adjustmentId: string,
  customerId: string,
  dto: CustomerRespondAdjustmentRequest
): Promise<PriceAdjustmentModel> {
  const existing = await prisma.priceAdjustment.findUnique({
    where: { id: adjustmentId },
    include: { booking: { select: { id: true, customerId: true } } },
  });
  if (!existing || existing.bookingId !== bookingId) {
    throw new JobMutationError(404, 'NOT_FOUND', `Adjustment ${adjustmentId} not found`);
  }
  if (existing.booking.customerId !== customerId) {
    throw new JobMutationError(403, 'FORBIDDEN', 'You do not own this booking');
  }

  if (
    existing.status !== PriceAdjustmentStatus.PENDING_CUSTOMER &&
    existing.status !== PriceAdjustmentStatus.DRAFT
  ) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      `Adjustment in status ${existing.status} cannot be responded to by customer`
    );
  }

  const nextStatus =
    dto.action === 'CONFIRM'
      ? PriceAdjustmentStatus.PENDING_COORDINATOR
      : PriceAdjustmentStatus.DISPUTED;

  const updated = await prisma.priceAdjustment.update({
    where: { id: adjustmentId },
    data: {
      status: nextStatus,
      customerConfirmedAt: dto.action === 'CONFIRM' ? new Date() : null,
      customerConfirmationMethod: CustomerConfirmationMethod.CUSTOMER_APP,
      customerNote: dto.note?.trim() || null,
    },
  });

  void notifyCoordinatorsForAdjustment({
    jobId: existing.jobId,
    bookingId: existing.bookingId,
    title:
      nextStatus === PriceAdjustmentStatus.DISPUTED
        ? 'Khách tranh chấp điều chỉnh giá'
        : 'Khách xác nhận điều chỉnh giá',
    body: `Đơn #${existing.jobId.slice(0, 8)} có khoản điều chỉnh ${existing.amountVnd.toLocaleString('vi-VN')}đ chuyển sang ${nextStatus}.`,
  });

  return mapPriceAdjustmentToModel(updated);
}

export async function coordinatorResolveAdjustment(
  adjustmentId: string,
  actor: AuthPrincipal,
  dto: CoordinatorResolveAdjustmentRequest
): Promise<JobAdjustmentsResponse> {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Only coordinators can finalize adjustments');
  }

  const existing = await prisma.priceAdjustment.findUnique({
    where: { id: adjustmentId },
  });
  if (!existing) {
    throw new JobMutationError(404, 'NOT_FOUND', `Adjustment ${adjustmentId} not found`);
  }

  const nextStatus =
    dto.action === 'APPROVE' ? PriceAdjustmentStatus.APPROVED : PriceAdjustmentStatus.REJECTED;

  let nextAmount = existing.amountVnd;
  if (dto.amountVnd !== undefined) {
    const parsed = Math.round(Number(dto.amountVnd));
    if (!Number.isFinite(parsed) || parsed === 0) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'amountVnd must be non-zero');
    }
    nextAmount = parsed;
  }

  await prisma.$transaction(async (tx) => {
    await tx.priceAdjustment.update({
      where: { id: adjustmentId },
      data: {
        status: nextStatus,
        amountVnd: nextAmount,
        reason: dto.reason?.trim() ? dto.reason.trim() : existing.reason,
        resolvedByCoordinatorId: actor.id,
        resolvedAt: new Date(),
      },
    });
    await recalculateBookingFinalPrice(tx, existing.bookingId);
  });

  void notifyStaffOnAdjustmentResolved({
    jobId: existing.jobId,
    bookingId: existing.bookingId,
    status: nextStatus,
    amountVnd: nextAmount,
  });

  return getJobAdjustments(existing.jobId, actor);
}
