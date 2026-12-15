import {
  AuthPrincipal,
  CoordinatorNotifyDelayRequest,
  CustomerReportDelayRequest,
  DelayStatus,
  ETA_GPS_RECALC_MIN_INTERVAL_MS,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  SLA_AT_RISK_BEFORE_MINUTES,
  SLA_DELAYED_AFTER_MINUTES,
  StaffDelayExplanationRequest,
  StaffRole,
  StaffStatus,
  UpdateJobEtaRequest,
  UpdateJobEtaResponse,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { realtimeHub } from '../realtime/socket';
import { createLogger } from '../utils/logger';
import { postBookingEventToCustomerChat } from './chat.service';
import { JobMutationError, assertJobOwnership } from './job-mutation.service';
import { createAndDispatchNotification } from './notification.service';
import { routingService } from './routing.service';

const slaLogger = createLogger('EtaSlaService');
const gpsRecalcCooldownByJob = new Map<string, number>();

export function computeInterpolatedEta(params: {
  status: JobStatus;
  scheduledAt: Date;
  pickupCheckinAt: Date | null;
  estimatedDurationMinutes: number | null;
  now?: Date;
}): Date | null {
  const now = params.now ?? new Date();
  if (
    params.status === JobStatus.ASSIGNED ||
    (params.status === JobStatus.IN_PROGRESS && !params.pickupCheckinAt)
  ) {
    return params.scheduledAt;
  }
  if (params.status === JobStatus.IN_TRANSIT) {
    const durationMin = params.estimatedDurationMinutes ?? 30;
    return new Date(now.getTime() + durationMin * 60_000);
  }
  return null;
}

export function evaluatePickupDelayTransition(params: {
  status: JobStatus;
  pickupCheckinAt: Date | null;
  scheduledAt: Date;
  etaAt: Date | null;
  currentDelayStatus: DelayStatus;
  now?: Date;
  atRiskBeforeMinutes?: number;
  delayedAfterMinutes?: number;
}): DelayStatus | null {
  if (
    params.pickupCheckinAt ||
    (params.status !== JobStatus.ASSIGNED && params.status !== JobStatus.IN_PROGRESS)
  ) {
    return null;
  }

  const now = params.now ?? new Date();
  const atRiskBeforeMs = (params.atRiskBeforeMinutes ?? SLA_AT_RISK_BEFORE_MINUTES) * 60_000;
  const delayedAfterMs = (params.delayedAfterMinutes ?? SLA_DELAYED_AFTER_MINUTES) * 60_000;

  if (
    params.currentDelayStatus !== DelayStatus.DELAYED &&
    now.getTime() >= params.scheduledAt.getTime() + delayedAfterMs
  ) {
    return DelayStatus.DELAYED;
  }

  if (params.currentDelayStatus === DelayStatus.ON_TIME) {
    const approachingUnstarted =
      params.status === JobStatus.ASSIGNED &&
      now.getTime() >= params.scheduledAt.getTime() - atRiskBeforeMs;
    const etaExceedsSchedule =
      params.etaAt != null && params.etaAt.getTime() > params.scheduledAt.getTime();
    if (approachingUnstarted || etaExceedsSchedule) {
      return DelayStatus.AT_RISK;
    }
  }

  return null;
}

async function listActiveCoordinatorIds(preferredCoordinatorId?: string | null): Promise<string[]> {
  if (preferredCoordinatorId) {
    return [preferredCoordinatorId];
  }
  const coordinators = await prisma.staff.findMany({
    where: { role: StaffRole.COORDINATOR, status: StaffStatus.ACTIVE },
    select: { id: true },
  });
  return coordinators.map((c) => c.id);
}

function emitJobEtaRealtime(params: {
  jobId: string;
  bookingId: string;
  customerId: string;
  staffIds: string[];
  etaAt: Date | null;
  delayStatus: DelayStatus;
}) {
  const payload = {
    jobId: params.jobId,
    bookingId: params.bookingId,
    etaAt: params.etaAt ? params.etaAt.toISOString() : null,
    delayStatus: params.delayStatus,
  };
  realtimeHub.emitToUser(params.customerId, 'job:eta_updated', payload);
  for (const staffId of params.staffIds) {
    realtimeHub.emitToUser(staffId, 'job:eta_updated', payload);
  }
}

export async function updateJobEtaFromGps(
  jobId: string,
  actor: AuthPrincipal,
  dto: UpdateJobEtaRequest
): Promise<UpdateJobEtaResponse> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: {
          id: true,
          customerId: true,
          pickupLat: true,
          pickupLng: true,
          dropoffLat: true,
          dropoffLng: true,
          estimatedDurationMinutes: true,
        },
      },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const now = new Date();
  const hasGps =
    typeof dto.latitude === 'number' &&
    Number.isFinite(dto.latitude) &&
    typeof dto.longitude === 'number' &&
    Number.isFinite(dto.longitude);

  const isPickupApproachPhase =
    (job.status === JobStatus.ASSIGNED || job.status === JobStatus.IN_PROGRESS) &&
    !job.pickupCheckinAt;
  const isTransitPhase = job.status === JobStatus.IN_TRANSIT;

  const targetLat = isTransitPhase ? job.booking.dropoffLat : job.booking.pickupLat;
  const targetLng = isTransitPhase ? job.booking.dropoffLng : job.booking.pickupLng;

  if (
    !hasGps ||
    (!isPickupApproachPhase && !isTransitPhase) ||
    targetLat == null ||
    targetLng == null
  ) {
    const fallbackEta =
      job.etaAt ??
      computeInterpolatedEta({
        status: job.status as JobStatus,
        scheduledAt: job.scheduledAt,
        pickupCheckinAt: job.pickupCheckinAt,
        estimatedDurationMinutes:
          job.estimatedDurationMinutes ?? job.booking.estimatedDurationMinutes ?? null,
        now,
      });

    if (!job.etaAt && fallbackEta) {
      await prisma.job.update({
        where: { id: job.id },
        data: { etaAt: fallbackEta },
      });
    }

    return {
      jobId: job.id,
      etaAt: fallbackEta ? fallbackEta.toISOString() : null,
      estimatedDurationMinutes:
        job.estimatedDurationMinutes ?? job.booking.estimatedDurationMinutes ?? null,
      source: 'INTERPOLATED',
    };
  }

  const lastRecalcAt = gpsRecalcCooldownByJob.get(job.id) ?? 0;
  if (now.getTime() - lastRecalcAt < ETA_GPS_RECALC_MIN_INTERVAL_MS && job.etaAt) {
    return {
      jobId: job.id,
      etaAt: job.etaAt.toISOString(),
      estimatedDurationMinutes:
        job.estimatedDurationMinutes ?? job.booking.estimatedDurationMinutes ?? null,
      source: 'GPS',
    };
  }

  let durationMinutes: number;
  try {
    durationMinutes = await routingService.estimateDurationMinutes(
      { latitude: dto.latitude!, longitude: dto.longitude! },
      { latitude: targetLat, longitude: targetLng }
    );
  } catch (err) {
    slaLogger.warn('GPS ETA recalculation failed, falling back to existing ETA', {
      jobId: job.id,
      message: (err as Error).message,
    });
    return {
      jobId: job.id,
      etaAt: job.etaAt ? job.etaAt.toISOString() : null,
      estimatedDurationMinutes:
        job.estimatedDurationMinutes ?? job.booking.estimatedDurationMinutes ?? null,
      source: 'INTERPOLATED',
    };
  }

  gpsRecalcCooldownByJob.set(job.id, now.getTime());
  const nextEtaAt = new Date(now.getTime() + durationMinutes * 60_000);
  const nextDelay = evaluatePickupDelayTransition({
    status: job.status as JobStatus,
    pickupCheckinAt: job.pickupCheckinAt,
    scheduledAt: job.scheduledAt,
    etaAt: nextEtaAt,
    currentDelayStatus: job.delayStatus as DelayStatus,
    now,
  });

  const updated = await prisma.job.update({
    where: { id: job.id },
    data: {
      etaAt: nextEtaAt,
      ...(nextDelay
        ? { delayStatus: nextDelay, delayDetectedAt: job.delayDetectedAt ?? now }
        : {}),
    },
  });

  const staffIds = job.assignments.map((a) => a.staffId);
  if (staffIds.length === 0) staffIds.push(job.assignedStaffId);
  emitJobEtaRealtime({
    jobId: job.id,
    bookingId: job.booking.id,
    customerId: job.booking.customerId,
    staffIds,
    etaAt: updated.etaAt,
    delayStatus: updated.delayStatus as DelayStatus,
  });

  if (nextDelay === DelayStatus.AT_RISK) {
    await createAndDispatchNotification({
      recipientType: NotificationRecipientType.STAFF,
      recipientId: job.assignedStaffId,
      type: NotificationType.JOB_AT_RISK,
      title: 'Cảnh báo sắp trễ giờ lấy hàng',
      body: `ETA hiện tại dự kiến trễ hơn giờ hẹn lấy hàng. Vui lòng kiểm tra hoặc gửi giải trình.`,
      data: { jobId: job.id, bookingId: job.booking.id, etaAt: nextEtaAt.toISOString() },
    });
  }

  return {
    jobId: updated.id,
    etaAt: updated.etaAt ? updated.etaAt.toISOString() : null,
    estimatedDurationMinutes: durationMinutes,
    source: 'GPS',
  };
}

export async function submitStaffDelayExplanation(
  jobId: string,
  actor: AuthPrincipal,
  dto: StaffDelayExplanationRequest
) {
  const reason = typeof dto.reason === 'string' ? dto.reason.trim() : '';
  const estimatedDelayMinutes = Number(dto.estimatedDelayMinutes);
  if (!reason) {
    throw new JobMutationError(400, 'VALIDATION_ERROR', 'Vui lòng nhập lý do trễ.');
  }
  if (!Number.isFinite(estimatedDelayMinutes) || estimatedDelayMinutes < 1 || estimatedDelayMinutes > 480) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Thời gian trễ dự kiến phải từ 1 đến 480 phút.'
    );
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: {
        select: { id: true, customerId: true, assignedCoordinatorId: true },
      },
      assignedStaff: { select: { id: true, displayName: true } },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }
  assertJobOwnership(job, actor);

  const now = new Date();
  const baseTime = Math.max(job.scheduledAt.getTime(), now.getTime());
  const nextEtaAt = new Date(baseTime + Math.round(estimatedDelayMinutes) * 60_000);
  const nextDelayStatus =
    job.delayStatus === DelayStatus.ON_TIME ? DelayStatus.AT_RISK : (job.delayStatus as DelayStatus);

  const updated = await prisma.job.update({
    where: { id: job.id },
    data: {
      staffDelayReason: reason,
      estimatedDelayMinutes: Math.round(estimatedDelayMinutes),
      staffDelayReportedAt: now,
      etaAt: nextEtaAt,
      delayStatus: nextDelayStatus,
      delayDetectedAt: job.delayDetectedAt ?? now,
    },
  });

  const coordinatorIds = await listActiveCoordinatorIds(job.booking.assignedCoordinatorId);
  const etaLabel = nextEtaAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const customerBody = `${job.assignedStaff.displayName} báo trễ (+${Math.round(estimatedDelayMinutes)} phút): ${reason}. Thời gian dự kiến mới: ${etaLabel}.`;
  const staffIds = job.assignments.map((a) => a.staffId);
  if (staffIds.length === 0) staffIds.push(job.assignedStaffId);

  await Promise.all([
    ...coordinatorIds.map((coordId) =>
      createAndDispatchNotification({
        recipientType: NotificationRecipientType.STAFF,
        recipientId: coordId,
        type: NotificationType.JOB_DELAY_REPORTED,
        title: `Nhân viên giải trình trễ đơn #${job.booking.id.slice(0, 8)}`,
        body: `${job.assignedStaff.displayName}: ${reason} (+${Math.round(estimatedDelayMinutes)} phút).`,
        data: {
          jobId: job.id,
          bookingId: job.booking.id,
          reason,
          estimatedDelayMinutes: Math.round(estimatedDelayMinutes),
          etaAt: nextEtaAt.toISOString(),
        },
      })
    ),
    createAndDispatchNotification({
      recipientType: NotificationRecipientType.CUSTOMER,
      recipientId: job.booking.customerId,
      type: NotificationType.JOB_DELAYED,
      title: `Cập nhật lịch hẹn đơn #${job.booking.id.slice(0, 8)}`,
      body: customerBody,
      data: {
        jobId: job.id,
        bookingId: job.booking.id,
        etaAt: nextEtaAt.toISOString(),
      },
    }),
    postBookingEventToCustomerChat({
      customerId: job.booking.customerId,
      bookingId: job.booking.id,
      summaryText: `Thông báo tiến độ: ${customerBody}`,
    }),
  ]);

  emitJobEtaRealtime({
    jobId: job.id,
    bookingId: job.booking.id,
    customerId: job.booking.customerId,
    staffIds,
    etaAt: nextEtaAt,
    delayStatus: updated.delayStatus,
  });

  return updated;
}

export async function notifyCustomerAboutDelay(
  jobId: string,
  actor: AuthPrincipal,
  dto: CoordinatorNotifyDelayRequest
) {
  if (actor.role !== 'coordinator') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ điều phối viên mới được gửi thông báo trễ cho khách.');
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      booking: { select: { id: true, customerId: true } },
      assignments: { select: { staffId: true } },
    },
  });
  if (!job) {
    throw new JobMutationError(404, 'NOT_FOUND', `Job ${jobId} not found`);
  }

  const now = new Date();
  let nextEtaAt = job.etaAt;
  if (dto.etaAt) {
    const parsed = new Date(dto.etaAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new JobMutationError(400, 'VALIDATION_ERROR', 'etaAt không hợp lệ.');
    }
    nextEtaAt = parsed;
  } else if (typeof dto.estimatedDelayMinutes === 'number' && Number.isFinite(dto.estimatedDelayMinutes)) {
    const mins = Math.max(1, Math.min(480, Math.round(dto.estimatedDelayMinutes)));
    const baseTime = Math.max(job.scheduledAt.getTime(), now.getTime());
    nextEtaAt = new Date(baseTime + mins * 60_000);
  }

  const updated = await prisma.job.update({
    where: { id: job.id },
    data: {
      coordinatorNotifiedCustomerAt: now,
      delayStatus: DelayStatus.DELAYED,
      delayDetectedAt: job.delayDetectedAt ?? now,
      ...(nextEtaAt ? { etaAt: nextEtaAt } : {}),
    },
  });

  const etaLabel = nextEtaAt
    ? nextEtaAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : null;
  const reasonText = dto.message?.trim() || job.staffDelayReason || 'Đội vận chuyển đang gặp chút chậm trễ trên đường.';
  const body = etaLabel
    ? `${reasonText} Thời gian dự kiến mới: ${etaLabel}.`
    : reasonText;

  await createAndDispatchNotification({
    recipientType: NotificationRecipientType.CUSTOMER,
    recipientId: job.booking.customerId,
    type: NotificationType.JOB_DELAYED,
    title: `Cập nhật lịch hẹn đơn #${job.booking.id.slice(0, 8)}`,
    body,
    data: {
      jobId: job.id,
      bookingId: job.booking.id,
      etaAt: nextEtaAt ? nextEtaAt.toISOString() : null,
    },
  });

  await postBookingEventToCustomerChat({
    customerId: job.booking.customerId,
    bookingId: job.booking.id,
    summaryText: `Thông báo từ điều phối viên: ${body}`,
  });

  const staffIds = job.assignments.map((a) => a.staffId);
  if (staffIds.length === 0) staffIds.push(job.assignedStaffId);
  emitJobEtaRealtime({
    jobId: job.id,
    bookingId: job.booking.id,
    customerId: job.booking.customerId,
    staffIds,
    etaAt: updated.etaAt,
    delayStatus: updated.delayStatus as DelayStatus,
  });

  return updated;
}

export async function reportCustomerDelay(
  bookingId: string,
  actor: AuthPrincipal,
  dto: CustomerReportDelayRequest
) {
  if (actor.role !== 'customer') {
    throw new JobMutationError(403, 'FORBIDDEN', 'Chỉ khách hàng mới được gửi báo trễ trên đơn này.');
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      job: {
        include: {
          assignments: { select: { staffId: true } },
        },
      },
    },
  });
  if (!booking || booking.customerId !== actor.id) {
    throw new JobMutationError(404, 'NOT_FOUND', `Booking ${bookingId} not found`);
  }
  if (!booking.job) {
    throw new JobMutationError(409, 'STATE_TRANSITION_ERROR', 'Đơn hàng chưa được điều phối cho nhân viên.');
  }

  const job = booking.job;
  if (
    job.pickupCheckinAt ||
    (job.status !== JobStatus.ASSIGNED && job.status !== JobStatus.IN_PROGRESS)
  ) {
    throw new JobMutationError(
      409,
      'STATE_TRANSITION_ERROR',
      'Chỉ có thể báo chưa thấy xe trước khi nhân viên check-in điểm lấy hàng.'
    );
  }

  const now = new Date();
  if (now.getTime() < job.scheduledAt.getTime()) {
    throw new JobMutationError(
      400,
      'VALIDATION_ERROR',
      'Chưa đến giờ hẹn lấy hàng, bạn chưa thể gửi báo trễ.'
    );
  }

  const updated = await prisma.job.update({
    where: { id: job.id },
    data: {
      customerDelayReportedAt: now,
    },
  });

  const noteText = dto.note?.trim()
    ? `Ghi chú khách hàng: ${dto.note.trim()}`
    : 'Khách hàng báo chưa thấy xe tới điểm lấy hàng.';

  const coordinatorIds = await listActiveCoordinatorIds(booking.assignedCoordinatorId);
  const staffIds = job.assignments.map((a) => a.staffId);
  if (staffIds.length === 0) staffIds.push(job.assignedStaffId);
  const recipientIds = Array.from(new Set([...coordinatorIds, ...staffIds]));

  await Promise.all(
    recipientIds.map((staffId) =>
      createAndDispatchNotification({
        recipientType: NotificationRecipientType.STAFF,
        recipientId: staffId,
        type: NotificationType.JOB_DELAY_REPORTED,
        title: `Khách báo chưa thấy xe (#${booking.id.slice(0, 8)})`,
        body: noteText,
        data: {
          jobId: job.id,
          bookingId: booking.id,
        },
      })
    )
  );

  return updated;
}

export async function sweepPickupDelaySla(): Promise<{ atRiskCount: number; delayedCount: number }> {
  const now = new Date();
  const candidates = await prisma.job.findMany({
    where: {
      pickupCheckinAt: null,
      status: { in: [JobStatus.ASSIGNED, JobStatus.IN_PROGRESS] },
      delayStatus: { not: DelayStatus.DELAYED },
    },
    include: {
      booking: {
        select: { id: true, customerId: true, assignedCoordinatorId: true },
      },
    },
  });

  let atRiskCount = 0;
  let delayedCount = 0;

  for (const job of candidates) {
    const nextStatus = evaluatePickupDelayTransition({
      status: job.status as JobStatus,
      pickupCheckinAt: job.pickupCheckinAt,
      scheduledAt: job.scheduledAt,
      etaAt: job.etaAt,
      currentDelayStatus: job.delayStatus as DelayStatus,
      now,
    });
    if (!nextStatus) continue;

    const result = await prisma.job.updateMany({
      where: { id: job.id, delayStatus: job.delayStatus },
      data: {
        delayStatus: nextStatus,
        delayDetectedAt: job.delayDetectedAt ?? now,
      },
    });
    if (result.count === 0) continue;

    if (nextStatus === DelayStatus.AT_RISK) {
      atRiskCount += 1;
      await createAndDispatchNotification({
        recipientType: NotificationRecipientType.STAFF,
        recipientId: job.assignedStaffId,
        type: NotificationType.JOB_AT_RISK,
        title: `Sắp tới giờ hẹn đơn #${job.booking.id.slice(0, 8)}`,
        body: 'Còn dưới 15 phút tới giờ hẹn lấy hàng. Vui lòng xuất phát hoặc gửi giải trình nếu có sự cố.',
        data: { jobId: job.id, bookingId: job.booking.id },
      });
    } else if (nextStatus === DelayStatus.DELAYED) {
      delayedCount += 1;
      const coordinatorIds = await listActiveCoordinatorIds(job.booking.assignedCoordinatorId);
      await Promise.all([
        ...coordinatorIds.map((coordId) =>
          createAndDispatchNotification({
            recipientType: NotificationRecipientType.STAFF,
            recipientId: coordId,
            type: NotificationType.JOB_DELAYED,
            title: `Cảnh báo trễ đơn #${job.booking.id.slice(0, 8)}`,
            body: 'Đơn hàng đã quá giờ hẹn lấy nhưng nhân viên chưa check-in. Vui lòng kiểm tra và phản hồi khách.',
            data: { jobId: job.id, bookingId: job.booking.id },
          })
        ),
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.CUSTOMER,
          recipientId: job.booking.customerId,
          type: NotificationType.JOB_DELAYED,
          title: `Đơn #${job.booking.id.slice(0, 8)} đang bị trễ giờ hẹn`,
          body: 'Đội vận chuyển đang trễ so với giờ hẹn lấy hàng. Điều phối viên đang kiểm tra và sẽ cập nhật lại cho bạn.',
          data: { jobId: job.id, bookingId: job.booking.id },
        }),
      ]);
    }
  }

  return { atRiskCount, delayedCount };
}
