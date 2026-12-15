import { Router, Request, Response } from 'express';
import { mapDisputeToModel } from '../services/dispute.service';
import {
  ApiResponse,
  BookingActorRole,
  BookingCompleteness,
  BookingModel,
  BookingStatus,
  calculateEconomyQuote,
  CancelBookingRequest,
  CancelBookingResponse,
  canTransitionBooking,
  computeBookingCompleteness,
  ConfirmBookingRequest,
  CustomerBookingDetailDto,
  CustomerBookingTrackingDto,
  CustomerBookingTrackingPhase,
  CustomerReportDelayRequest,
  CustomerRespondAdjustmentRequest,
  DelayStatus,
  DispatchBookingRequest,
  DispatchBookingResponse,
  EconomyBulkyItemInput,
  EconomyLocationAccess,
  EconomyQuoteBreakdown,
  EconomyVehicleTier,
  EndpointContact,
  EndpointPresence,
  isLikelyOutsideDaNangAddress,
  isWithinDaNangBounds,
  ItemReconciliationStatus,
  ItemSource,
  JobStatus,
  NotificationRecipientType,
  NotificationType,
  PriceAdjustmentModel,
  PricingSource,
  UpdateBookingDocumentRequest,
  UpdateBookingPricingRequest,
} from '@student-moving/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import {
  getActiveChatCoordinatorForCustomer,
  isCoordinatorAssignedToCustomer,
  postBookingEventToCustomerChat,
  submitCustomerBookingToChat,
} from '../services/chat.service';
import { ensureCoordinatorClaimedCustomerRoom } from '../services/coordinator-queue.service';
import { createAndDispatchNotification } from '../services/notification.service';
import { realtimeHub } from '../realtime/socket';
import {
  dispatchBookingToJob,
  JobMutationError,
} from '../services/job-mutation.service';
import { reportCustomerDelay } from '../services/eta-sla.service';
import {
  buildSettlementFromBooking,
  customerRespondAdjustment,
  mapPriceAdjustmentToModel,
} from '../services/price-adjustment.service';
import { phoneBloomService } from '../services/phone-bloom.service';
import {
  OutOfServiceAreaError,
  parseGeoPoint,
  routingService,
} from '../services/routing.service';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireRoles,
} from '../middlewares/auth.middleware';
import { sendRouteError } from '../middlewares/errorHandler';
import { createLogger } from '../utils/logger';

const bookingLogger = createLogger('Booking');

async function notifyCoordinatorsOnBookingChange(params: {
  action: 'CREATED' | 'CLAIMED' | 'UPDATED' | 'PRICED' | 'CONFIRMED' | 'CANCELLED' | 'DISPATCHED';
  booking: {
    id: string;
    status: string;
    customerId: string;
    assignedCoordinatorId?: string | null;
  };
  notifyTitle?: string;
  notifyBody?: string;
}): Promise<void> {
  const { action, booking, notifyTitle, notifyBody } = params;
  realtimeHub.emitToCoordinators('coordinator:booking_updated', {
    action,
    bookingId: booking.id,
    status: booking.status,
    customerId: booking.customerId,
    assignedCoordinatorId: booking.assignedCoordinatorId ?? null,
    updatedAt: new Date().toISOString(),
  });

  if (!notifyTitle || !notifyBody) return;
  try {
    const targets = booking.assignedCoordinatorId
      ? [booking.assignedCoordinatorId]
      : realtimeHub.getOnlineCoordinatorIds();
    await Promise.all(
      targets.map((recipientId) =>
        createAndDispatchNotification({
          recipientType: NotificationRecipientType.STAFF,
          recipientId,
          type: NotificationType.ROOM_OFFER,
          title: notifyTitle,
          body: notifyBody,
          data: {
            bookingId: booking.id,
            customerId: booking.customerId,
            action,
          },
        })
      )
    );
  } catch (err) {
    bookingLogger.warn('Failed to dispatch coordinator booking notification', {
      bookingId: booking.id,
      action,
      error: (err as Error).message,
    });
  }
}

export const bookingRouter = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_BOOKING_STATUSES: BookingStatus[] = [
  'CREATED',
  'PENDING_CUSTOMER_CONFIRM',
  'CONFIRMED',
  'CANCELLED',
  'CONVERTED',
];

const VALID_VEHICLE_TIERS: EconomyVehicleTier[] = [
  'MINI_TRUCK_350',
  'VAN_500',
  'TRUCK_1000',
];

function inferVehicleTier(
  explicitTier: unknown,
  estimatedVolume: number
): EconomyVehicleTier {
  if (typeof explicitTier === 'string' && VALID_VEHICLE_TIERS.includes(explicitTier as EconomyVehicleTier)) {
    return explicitTier as EconomyVehicleTier;
  }
  if (estimatedVolume <= 2.5) return 'MINI_TRUCK_350';
  if (estimatedVolume <= 6.0) return 'VAN_500';
  return 'TRUCK_1000';
}

async function computeBookingRouteAndEconomy(params: {
  pickupPoint: { latitude: number; longitude: number } | null;
  dropoffPoint: { latitude: number; longitude: number } | null;
  vehicleTier: EconomyVehicleTier;
  laborHelperCount: number;
  bulkyItems: EconomyBulkyItemInput[];
  pickupAccess: Partial<EconomyLocationAccess> | null;
  dropoffAccess: Partial<EconomyLocationAccess> | null;
  isPreliminary: boolean;
}) {
  let approachDistanceKm: number | null = null;
  let transitDistanceKm: number | null = null;
  let approachPolyline: string | null = null;
  let transitPolyline: string | null = null;
  let estimatedDurationMinutes: number | null = null;
  let estimatedPrice: number | null = null;
  let pricingSource: PricingSource = PricingSource.PENDING_MANUAL;
  let quoteBreakdown: EconomyQuoteBreakdown | null = null;
  let pricingVersion: string | null = null;

  if (params.pickupPoint && params.dropoffPoint) {
    const computed = await routingService.tryComputeQuoteForBooking(
      params.pickupPoint,
      params.dropoffPoint
    );
    if (computed) {
      approachDistanceKm = computed.quote.approachRouteDistanceKm ?? 0;
      transitDistanceKm = computed.quote.transitRouteDistanceKm;
      approachPolyline = computed.approachPolyline ?? null;
      transitPolyline = computed.transitPolyline ?? null;
      estimatedDurationMinutes = computed.estimatedDurationMinutes ?? null;

      quoteBreakdown = calculateEconomyQuote({
        vehicleTier: params.vehicleTier,
        pickup: params.pickupPoint,
        dropoff: params.dropoffPoint,
        approachRouteKm: computed.quote.approachRouteDistanceKm,
        transitRouteKm: computed.quote.transitRouteDistanceKm,
        laborHelperCount: params.laborHelperCount,
        bulkyItems: params.bulkyItems,
        pickupAccess: params.pickupAccess,
        dropoffAccess: params.dropoffAccess,
        isPreliminary: params.isPreliminary,
      });

      estimatedPrice = quoteBreakdown.baseTotalVnd;
      pricingVersion = quoteBreakdown.pricingVersion;
      pricingSource = PricingSource.MAP_ESTIMATE;
    }
  }

  return {
    approachDistanceKm,
    transitDistanceKm,
    approachPolyline,
    transitPolyline,
    estimatedDurationMinutes,
    estimatedPrice,
    pricingSource,
    quoteBreakdown,
    pricingVersion,
  };
}

function resolveTracking(booking: {
  status: string;
  job?: {
    id?: string;
    status: string;
    scheduledAt: Date;
    pickupCheckinAt: Date | null;
    deliveryAt: Date | null;
    estimatedDurationMinutes?: number | null;
    etaAt?: Date | null;
    actualArrivalAt?: Date | null;
    delayStatus?: string | null;
    staffDelayReason?: string | null;
    estimatedDelayMinutes?: number | null;
    coordinatorNotifiedCustomerAt?: Date | null;
    customerDelayReportedAt?: Date | null;
    assignedStaff?: {
      id?: string;
      displayName: string;
      phone: string;
    } | null;
    assignments?: Array<{
      staff?: {
        id: string;
        displayName: string;
        phone: string;
      } | null;
    }>;
    completionReceipt?: {
      confirmedByName: string;
      confirmedAt: Date;
      note: string | null;
      signature?: {
        signerName: string;
        signedAt: Date;
        storageKey?: string;
      } | null;
    } | null;
  } | null;
}): CustomerBookingTrackingDto {
  const job = booking.job ?? null;
  let phase: CustomerBookingTrackingPhase = 'CREATED';
  let phaseLabel = 'Đã tiếp nhận yêu cầu';

  if (booking.status === 'CANCELLED') {
    phase = 'CANCELLED';
    phaseLabel = 'Đã hủy lịch';
  } else if (booking.status === 'PENDING_CUSTOMER_CONFIRM') {
    phase = 'PENDING_CUSTOMER_CONFIRM';
    phaseLabel = 'Chờ bạn kiểm tra & xác nhận';
  } else if (booking.status === 'CONFIRMED') {
    phase = 'CONFIRMED';
    phaseLabel = 'Đã xác nhận lịch';
  } else if (booking.status === 'CONVERTED') {
    if (job?.status === 'DISPUTED') {
      phase = 'COMPLETED';
      phaseLabel = 'Đang xử lý khiếu nại';
    } else if (job?.status === 'CLIENT_CONFIRMED') {
      phase = 'COMPLETED';
      phaseLabel = 'Khách đã xác nhận nghiệm thu';
    } else if (job?.status === 'CLOSED') {
      phase = 'COMPLETED';
      phaseLabel = 'Đã hoàn tất & chốt đơn';
    } else if (job?.status === 'COMPLETED') {
      phase = 'COMPLETED';
      phaseLabel = 'Chờ khách xác nhận nghiệm thu';
    } else if (job?.status === 'ABANDONED') {
      phase = 'CANCELLED';
      phaseLabel = 'Chuyến bị hủy / Sự cố';
    } else if (job?.status === 'IN_TRANSIT' || job?.status === 'DELIVERY_INSPECTION') {
      phase = 'IN_TRANSIT';
      phaseLabel = 'Đang vận chuyển';
    } else {
      phase = 'IN_PROGRESS';
      phaseLabel = 'Đang triển khai';
    }
  }

  return {
    phase,
    phaseLabel,
    jobId: job?.id ?? null,
    jobStatus: (job?.status as JobStatus) ?? null,
    scheduledAt: job?.scheduledAt ? job.scheduledAt.toISOString() : null,
    pickupCheckinAt: job?.pickupCheckinAt ? job.pickupCheckinAt.toISOString() : null,
    deliveryAt: job?.deliveryAt ? job.deliveryAt.toISOString() : null,
    estimatedDurationMinutes: job?.estimatedDurationMinutes ?? null,
    etaAt: job?.etaAt ? job.etaAt.toISOString() : null,
    actualArrivalAt: job?.actualArrivalAt ? job.actualArrivalAt.toISOString() : null,
    delayStatus: (job?.delayStatus as DelayStatus) ?? null,
    staffDelayReason: job?.staffDelayReason ?? null,
    estimatedDelayMinutes: job?.estimatedDelayMinutes ?? null,
    coordinatorNotifiedCustomerAt: job?.coordinatorNotifiedCustomerAt
      ? job.coordinatorNotifiedCustomerAt.toISOString()
      : null,
    customerDelayReportedAt: job?.customerDelayReportedAt
      ? job.customerDelayReportedAt.toISOString()
      : null,
    assignedStaff: job?.assignedStaff
      ? {
          displayName: job.assignedStaff.displayName,
          phone: job.assignedStaff.phone,
        }
      : null,
    assignedStaffList: (() => {
      const fromAssignments = (job?.assignments ?? [])
        .map((a) => a.staff)
        .filter((s): s is { id: string; displayName: string; phone: string } => Boolean(s));
      if (fromAssignments.length > 0) {
        return fromAssignments.map((s) => ({
          id: s.id,
          displayName: s.displayName,
          phone: s.phone,
        }));
      }
      if (job?.assignedStaff) {
        return [
          {
            id: job.assignedStaff.id ?? 'primary',
            displayName: job.assignedStaff.displayName,
            phone: job.assignedStaff.phone,
          },
        ];
      }
      return [];
    })(),
    completionReceipt: job?.completionReceipt
      ? {
          confirmedByName: job.completionReceipt.confirmedByName,
          confirmedAt: job.completionReceipt.confirmedAt.toISOString(),
          note: job.completionReceipt.note,
          signerName: job.completionReceipt.signature?.signerName ?? null,
          signedAt: job.completionReceipt.signature?.signedAt
            ? job.completionReceipt.signature.signedAt.toISOString()
            : null,
          signatureImageKey: job.completionReceipt.signature?.storageKey ?? null,
        }
      : null,
  };
}

function mapBookingBase(b: {
  id: string;
  customerId: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
  approachDistanceKm: unknown;
  transitDistanceKm: unknown;
  approachPolyline?: string | null;
  transitPolyline?: string | null;
  estimatedDurationMinutes?: number | null;
  estimatedPrice: number | null;
  finalPrice: number | null;
  pricingSource: string;
  pricingNote: string | null;
  estimatedVolume: unknown;
  preferredTime: Date;
  contactPhone?: string | null;
  pickupPresence?: string | null;
  dropoffPresence?: string | null;
  pickupContact?: unknown;
  dropoffContact?: unknown;
  rideAlong?: boolean | null;
  customerNote?: string | null;
  packageId?: string | null;
  vehicleTier?: string | null;
  completeness?: string | null;
  laborHelperCount?: number | null;
  bulkyItems?: unknown;
  pickupAccess?: unknown;
  dropoffAccess?: unknown;
  pricingVersion?: string | null;
  isPreliminaryQuote?: boolean | null;
  quoteBreakdown?: unknown;
  createdByRole?: string | null;
  createdByCoordinatorId?: string | null;
  assignedCoordinatorId?: string | null;
  assignedCoordinator?: { id: string; displayName: string } | null;
  lastEditedByRole?: string | null;
  lastEditedAt?: Date | null;
  customerConfirmedAt?: Date | null;
  coordinatorConfirmedAt?: Date | null;
  status: string;
  cancellationReason: string | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customer: {
    id: string;
    phone: string;
    displayName: string;
    createdAt: Date;
    updatedAt: Date;
  };
}): BookingModel {
  return {
    id: b.id,
    customerId: b.customerId,
    pickupAddress: b.pickupAddress,
    dropoffAddress: b.dropoffAddress,
    pickupLat: b.pickupLat ?? null,
    pickupLng: b.pickupLng ?? null,
    dropoffLat: b.dropoffLat ?? null,
    dropoffLng: b.dropoffLng ?? null,
    approachDistanceKm: b.approachDistanceKm != null ? Number(b.approachDistanceKm) : null,
    transitDistanceKm: b.transitDistanceKm != null ? Number(b.transitDistanceKm) : null,
    approachPolyline: b.approachPolyline ?? null,
    transitPolyline: b.transitPolyline ?? null,
    estimatedDurationMinutes: b.estimatedDurationMinutes ?? null,
    estimatedPrice: b.estimatedPrice ?? null,
    finalPrice: b.finalPrice ?? null,
    pricingSource: b.pricingSource as PricingSource,
    pricingNote: b.pricingNote ?? null,
    estimatedVolume: Number(b.estimatedVolume),
    preferredTime: b.preferredTime.toISOString(),
    contactPhone: b.contactPhone ?? null,
    pickupPresence: (b.pickupPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
    dropoffPresence: (b.dropoffPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
    pickupContact: (b.pickupContact as EndpointContact | null) ?? null,
    dropoffContact: (b.dropoffContact as EndpointContact | null) ?? null,
    rideAlong: Boolean(b.rideAlong),
    customerNote: b.customerNote ?? null,
    packageId: b.packageId ?? null,
    vehicleTier: (b.vehicleTier as EconomyVehicleTier) ?? null,
    completeness: (b.completeness as BookingCompleteness) ?? BookingCompleteness.INCOMPLETE,
    laborHelperCount: b.laborHelperCount ?? 0,
    bulkyItems: Array.isArray(b.bulkyItems) ? (b.bulkyItems as EconomyBulkyItemInput[]) : null,
    pickupAccess: (b.pickupAccess as Partial<EconomyLocationAccess>) ?? null,
    dropoffAccess: (b.dropoffAccess as Partial<EconomyLocationAccess>) ?? null,
    pricingVersion: b.pricingVersion ?? null,
    isPreliminaryQuote: b.isPreliminaryQuote ?? true,
    quoteBreakdown: (b.quoteBreakdown as EconomyQuoteBreakdown) ?? null,
    createdByRole: (b.createdByRole as BookingActorRole) ?? BookingActorRole.CUSTOMER,
    createdByCoordinatorId: b.createdByCoordinatorId ?? null,
    assignedCoordinatorId: b.assignedCoordinatorId ?? null,
    assignedCoordinatorName: b.assignedCoordinator?.displayName ?? null,
    lastEditedByRole: (b.lastEditedByRole as BookingActorRole) ?? BookingActorRole.CUSTOMER,
    lastEditedAt: b.lastEditedAt ? b.lastEditedAt.toISOString() : null,
    customerConfirmedAt: b.customerConfirmedAt ? b.customerConfirmedAt.toISOString() : null,
    coordinatorConfirmedAt: b.coordinatorConfirmedAt ? b.coordinatorConfirmedAt.toISOString() : null,
    status: b.status as BookingStatus,
    cancellationReason: b.cancellationReason ?? null,
    cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
    customer: {
      id: b.customer.id,
      phone: b.customer.phone,
      displayName: b.customer.displayName,
      createdAt: b.customer.createdAt.toISOString(),
      updatedAt: b.customer.updatedAt.toISOString(),
    },
  };
}

function mapBookingDetail(b: Parameters<typeof mapBookingBase>[0] & {
  job?: (NonNullable<Parameters<typeof resolveTracking>[0]['job']> & {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items?: any[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    evidences?: any[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    priceAdjustments?: any[];
    assignments?: Array<{ staff: { id: string; displayName: string } }>;
    assignedStaff?: { id: string; displayName: string } | null;
  }) | null;
}): CustomerBookingDetailDto {
  const job = b.job;
  const staffMap = new Map<string, { id: string; displayName: string }>();
  if (job?.assignedStaff) {
    staffMap.set(job.assignedStaff.id, {
      id: job.assignedStaff.id,
      displayName: job.assignedStaff.displayName,
    });
  }
  for (const assignment of job?.assignments || []) {
    if (assignment.staff) {
      staffMap.set(assignment.staff.id, {
        id: assignment.staff.id,
        displayName: assignment.staff.displayName,
      });
    }
  }

  const checklist = job
    ? {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        items: (job.items || []).map((i: any) => ({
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
        evidences: (job.evidences || []).map((e: any) => ({
          id: e.id,
          jobId: e.jobId,
          itemId: e.itemId,
          capturedByStaffId: e.capturedByStaffId ?? null,
          type: e.type,
          storageKey: e.storageKey,
          mimeType: e.mimeType,
          fileSize: Number(e.fileSize),
          capturedAt: e.capturedAt.toISOString(),
          latitude: e.latitude !== null && e.latitude !== undefined ? Number(e.latitude) : null,
          longitude: e.longitude !== null && e.longitude !== undefined ? Number(e.longitude) : null,
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString(),
        })),
        assignedStaffList: Array.from(staffMap.values()),
      }
    : null;

  const adjustments = Array.isArray(job?.priceAdjustments)
    ? job.priceAdjustments.map(mapPriceAdjustmentToModel)
    : undefined;
  const settlement =
    adjustments !== undefined ? buildSettlementFromBooking(b, adjustments) : undefined;

  return {
    ...mapBookingBase(b),
    tracking: resolveTracking(b),
    ...(job && (job.items || job.evidences) ? { checklist } : {}),
    ...(adjustments !== undefined ? { adjustments } : {}),
    ...(settlement !== undefined ? { settlement } : {}),
    ...(Array.isArray((job as any)?.disputes)
      ? { disputes: (job as any).disputes.map(mapDisputeToModel) }
      : {}),
  };
}

const bookingInclude = {
  customer: true,
  assignedCoordinator: { select: { id: true, displayName: true } },
  job: {
    include: {
      assignedStaff: true,
      assignments: { include: { staff: true } },
      completionReceipt: {
        include: {
          signature: true,
        },
      },
      disputes: {
        include: {
          reportedByCustomer: { select: { displayName: true } },
          item: { select: { name: true } },
          resolvedByCoordinator: { select: { displayName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      priceAdjustments: {
        orderBy: { createdAt: 'asc' },
      },
    },
  },
} as const;

const bookingDetailInclude = {
  customer: true,
  assignedCoordinator: { select: { id: true, displayName: true } },
  job: {
    include: {
      assignedStaff: true,
      assignments: { include: { staff: true } },
      items: {
        include: { inspections: true },
        orderBy: { createdAt: 'asc' },
      },
      evidences: {
        orderBy: { capturedAt: 'asc' },
      },
      completionReceipt: {
        include: {
          signature: true,
        },
      },
      disputes: {
        include: {
          reportedByCustomer: { select: { displayName: true } },
          item: { select: { name: true } },
          resolvedByCoordinator: { select: { displayName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      priceAdjustments: {
        orderBy: { createdAt: 'asc' },
      },
    },
  },
} as const;

// GET /api/bookings
bookingRouter.get(
  '/',
  authenticateToken,
  requireRoles('customer', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<CustomerBookingDetailDto[]>>) => {
    const user = req.user!;
    const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;
    const queryCustomerId =
      typeof req.query.customerId === 'string' ? req.query.customerId.trim() : undefined;

    if (statusParam && !VALID_BOOKING_STATUSES.includes(statusParam as BookingStatus)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Trạng thái lọc không hợp lệ.',
        },
      });
      return;
    }

    try {
      // IDOR isolation: Customers can only query their own bookings; ignore query.customerId
      const effectiveCustomerId = user.role === 'customer' ? user.id : queryCustomerId;

      const bookings = await prisma.booking.findMany({
        where: {
          ...(effectiveCustomerId ? { customerId: effectiveCustomerId } : {}),
          ...(statusParam ? { status: statusParam as BookingStatus } : {}),
        },
        omit: {
          approachPolyline: true,
          transitPolyline: true,
          quoteBreakdown: true,
        },
        include: bookingInclude,
        orderBy: { createdAt: 'desc' },
      });

      res.json({
        success: true,
        data: bookings.map(mapBookingDetail),
      });
    } catch (error) {
      sendRouteError(req, res, error, 'FETCH_BOOKINGS_FAILED');
    }
  }
);

// GET /api/bookings/:id
bookingRouter.get(
  '/:id',
  authenticateToken,
  requireRoles('customer', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<CustomerBookingDetailDto>>) => {
    const { id } = req.params;
    const user = req.user!;

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    try {
      const booking = await prisma.booking.findUnique({
        where: { id },
        include: bookingDetailInclude,
      });

      if (!booking) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Không tìm thấy đơn đặt lịch yêu cầu.' },
        });
        return;
      }

      if (user.role === 'customer' && booking.customerId !== user.id) {
        res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'Bạn không có quyền xem thông tin đơn đặt lịch của khách hàng khác.',
          },
        });
        return;
      }

      res.json({
        success: true,
        data: mapBookingDetail(booking),
      });
    } catch (error) {
      sendRouteError(req, res, error, 'FETCH_BOOKING_FAILED');
    }
  }
);

// POST /api/bookings/:id/cancel
bookingRouter.post(
  '/:id/cancel',
  authenticateToken,
  requireRoles('customer', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<CancelBookingResponse>>) => {
    const { id } = req.params;
    const user = req.user!;
    const body = (req.body || {}) as CancelBookingRequest;

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    const rawReason = body.reason ?? body.cancellationReason ?? '';
    const trimmedReason = typeof rawReason === 'string' ? rawReason.trim() : '';

    if (trimmedReason.length < 5) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Vui lòng nhập lý do hủy lịch tối thiểu 5 ký tự.',
        },
      });
      return;
    }

    try {
      const booking = await authorizeBookingMutationAccess(req, res, id);
      if (!booking) return;

      if (booking.status === 'CONVERTED') {
        res.status(409).json({
          success: false,
          error: {
            code: 'STATE_TRANSITION_ERROR',
            message:
              'Đơn chuyển trọ đã được điều phối nhân viên. Vui lòng liên hệ tổng đài để được hỗ trợ điều chỉnh',
          },
        });
        return;
      }

      if (booking.status === 'CANCELLED') {
        res.status(409).json({
          success: false,
          error: {
            code: 'STATE_TRANSITION_ERROR',
            message: 'Đơn chuyển trọ này đã được hủy trước đó.',
          },
        });
        return;
      }

      const updated = await prisma.booking.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancellationReason: trimmedReason,
          cancelledAt: new Date(),
        },
      });

      bookingLogger.info('Cancelled booking', { bookingId: updated.id, by: user.id, role: user.role });

      await notifyCoordinatorsOnBookingChange({
        action: 'CANCELLED',
        booking: updated,
        ...(user.role === 'customer'
          ? {
              notifyTitle: 'Khách hàng đã hủy đơn',
              notifyBody: `Đơn #${updated.id.slice(0, 8)} đã bị hủy: ${trimmedReason.slice(0, 80)}`,
            }
          : {}),
      });

      res.json({
        success: true,
        data: {
          id: updated.id,
          status: updated.status as BookingStatus,
          cancellationReason: updated.cancellationReason,
          cancelledAt: updated.cancelledAt ? updated.cancelledAt.toISOString() : null,
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      sendRouteError(req, res, error, 'CANCEL_BOOKING_FAILED');
    }
  }
);

const VALID_ENDPOINT_PRESENCES = new Set<string>(Object.values(EndpointPresence));

function resolveEndpointPresenceInput(params: {
  endpoint: 'pickup' | 'dropoff';
  rawPresence: unknown;
  rawContact: unknown;
  fallbackPresence: EndpointPresence;
  fallbackContact: EndpointContact | null;
  details: Array<{ field: string; message: string }>;
}): { presence: EndpointPresence; contact: EndpointContact | null } {
  const fieldPrefix = params.endpoint;
  let presence = params.fallbackPresence;

  if (params.rawPresence !== undefined && params.rawPresence !== null) {
    if (typeof params.rawPresence !== 'string' || !VALID_ENDPOINT_PRESENCES.has(params.rawPresence)) {
      params.details.push({
        field: `${fieldPrefix}Presence`,
        message: `Giá trị hiện diện tại ${fieldPrefix} không hợp lệ.`,
      });
      return { presence: params.fallbackPresence, contact: params.fallbackContact };
    }
    presence = params.rawPresence as EndpointPresence;
  }

  if (presence !== EndpointPresence.REPRESENTATIVE) {
    return { presence, contact: null };
  }

  const candidate =
    params.rawContact !== undefined ? params.rawContact : params.fallbackContact;
  if (!candidate || typeof candidate !== 'object') {
    params.details.push({
      field: `${fieldPrefix}Contact`,
      message: `Cần nhập họ tên và số điện thoại người đại diện tại điểm ${
        params.endpoint === 'pickup' ? 'lấy' : 'giao'
      }.`,
    });
    return { presence, contact: null };
  }

  const rawName = (candidate as { name?: unknown }).name;
  const rawPhone = (candidate as { phone?: unknown }).phone;
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  const phone = typeof rawPhone === 'string' ? rawPhone.trim() : '';

  if (name.length < 2) {
    params.details.push({
      field: `${fieldPrefix}Contact`,
      message: 'Họ tên người đại diện phải có ít nhất 2 ký tự.',
    });
  }
  if (!/^[0-9+]{9,15}$/.test(phone)) {
    params.details.push({
      field: `${fieldPrefix}Contact`,
      message: 'Số điện thoại người đại diện không hợp lệ (9 đến 15 chữ số).',
    });
  }

  return {
    presence,
    contact: name.length >= 2 && /^[0-9+]{9,15}$/.test(phone) ? { name, phone } : null,
  };
}

// POST /api/bookings
bookingRouter.post(
  '/',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>, next) => {
    // Authenticate when Authorization header is provided so customerId comes from JWT claims
    if (req.headers.authorization) {
      await authenticateToken(req, res, () => next());
      return;
    }
    next();
  },
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    const {
      customerId: inputCustomerId,
      phone,
      contactPhone,
      pickupAddress,
      dropoffAddress,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      estimatedVolume,
      preferredTime,
      customerNote,
      packageId,
      vehicleTier: inputVehicleTier,
      laborHelperCount,
      bulkyItems,
      pickupAccess,
      dropoffAccess,
      pickupPresence,
      dropoffPresence,
      pickupContact,
      dropoffContact,
      rideAlong,
      serviceAreaConfirmed,
      roomId,
    } = req.body;

    const isCoordinatorActor = req.user?.role === 'coordinator';
    const authenticatedCustomerId = req.user?.role === 'customer' ? req.user.id : undefined;
    const details: Array<{ field: string; message: string }> = [];

    if (serviceAreaConfirmed === false) {
      details.push({
        field: 'pickupAddress',
        message: 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.',
      });
    }

    const parsedPickupCoord = parseGeoPoint(pickupLat, pickupLng);
    const parsedDropoffCoord = parseGeoPoint(dropoffLat, dropoffLng);
    if (parsedPickupCoord && !isWithinDaNangBounds(parsedPickupCoord)) {
      details.push({
        field: 'pickupAddress',
        message: 'Tọa độ điểm đón nằm ngoài khu vực TP. Đà Nẵng.',
      });
    }
    if (parsedDropoffCoord && !isWithinDaNangBounds(parsedDropoffCoord)) {
      details.push({
        field: 'dropoffAddress',
        message: 'Tọa độ điểm đến nằm ngoài khu vực TP. Đà Nẵng.',
      });
    }

    const effectivePickupAddress =
      typeof pickupAddress === 'string' && pickupAddress.trim()
        ? pickupAddress.trim()
        : parsedPickupCoord
          ? `Vị trí đã ghim trên bản đồ (${parsedPickupCoord.latitude.toFixed(5)}, ${parsedPickupCoord.longitude.toFixed(5)})`
          : '';
    const effectiveDropoffAddress =
      typeof dropoffAddress === 'string' && dropoffAddress.trim()
        ? dropoffAddress.trim()
        : parsedDropoffCoord
          ? `Vị trí đã ghim trên bản đồ (${parsedDropoffCoord.latitude.toFixed(5)}, ${parsedDropoffCoord.longitude.toFixed(5)})`
          : '';

    if (!effectivePickupAddress) {
      details.push({ field: 'pickupAddress', message: 'Pickup address is required' });
    } else if (isLikelyOutsideDaNangAddress(effectivePickupAddress)) {
      details.push({
        field: 'pickupAddress',
        message: 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.',
      });
    }

    if (!effectiveDropoffAddress) {
      details.push({ field: 'dropoffAddress', message: 'Dropoff address is required' });
    } else if (isLikelyOutsideDaNangAddress(effectiveDropoffAddress)) {
      details.push({
        field: 'dropoffAddress',
        message: 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.',
      });
    }

    const volumeNum = Number(estimatedVolume);
    if (isNaN(volumeNum) || volumeNum <= 0) {
      details.push({ field: 'estimatedVolume', message: 'Estimated volume must be greater than 0' });
    } else if (volumeNum > 50) {
      details.push({ field: 'estimatedVolume', message: 'Estimated volume cannot exceed 50 m³' });
    }

    if (!preferredTime) {
      details.push({ field: 'preferredTime', message: 'Preferred time is required' });
    } else {
      const prefDate = new Date(preferredTime);
      if (isNaN(prefDate.getTime())) {
        details.push({
          field: 'preferredTime',
          message: 'Preferred time must be a valid ISO 8601 date string',
        });
      } else {
        const now = Date.now();
        const minAllowed = now + 2 * 60 * 60 * 1000 - 2 * 60 * 1000;
        if (prefDate.getTime() < minAllowed) {
          details.push({
            field: 'preferredTime',
            message: 'Preferred time must be at least 2 hours in advance',
          });
        }
      }
    }

    if (isCoordinatorActor && (!inputCustomerId || typeof inputCustomerId !== 'string')) {
      details.push({
        field: 'customerId',
        message: 'Điều phối viên phải chọn khách hàng được gán để tạo đơn hộ.',
      });
    }

    if (
      !isCoordinatorActor &&
      !authenticatedCustomerId &&
      !inputCustomerId &&
      (!phone || typeof phone !== 'string' || !phone.trim())
    ) {
      details.push({
        field: 'phone',
        message: 'Either customerId or valid phone number is required for booking',
      });
    } else if (
      !authenticatedCustomerId &&
      phone &&
      !/^[0-9+]{9,15}$/.test(phone.trim())
    ) {
      details.push({
        field: 'phone',
        message: 'Phone number format is invalid (must be 9 to 15 digits)',
      });
    }

    if (contactPhone && (typeof contactPhone !== 'string' || !/^[0-9+]{9,15}$/.test(contactPhone.trim()))) {
      details.push({
        field: 'contactPhone',
        message: 'Số điện thoại liên hệ không hợp lệ (9 đến 15 chữ số).',
      });
    }

    const resolvedRideAlong = Boolean(rideAlong);
    const resolvedPickupPresence = resolveEndpointPresenceInput({
      endpoint: 'pickup',
      rawPresence: pickupPresence,
      rawContact: pickupContact,
      fallbackPresence: EndpointPresence.CUSTOMER,
      fallbackContact: null,
      details,
    });
    const resolvedDropoffPresence = resolveEndpointPresenceInput({
      endpoint: 'dropoff',
      rawPresence: dropoffPresence,
      rawContact: dropoffContact,
      fallbackPresence: EndpointPresence.CUSTOMER,
      fallbackContact: null,
      details,
    });

    if (details.length > 0) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid booking input',
          details,
        },
      });
      return;
    }

    try {
      let resolvedCustomerId = authenticatedCustomerId || inputCustomerId;

      if (!resolvedCustomerId && phone) {
        const cleanPhone = phone.trim();
        const existingCustomer = await prisma.customer.findUnique({
          where: { phone: cleanPhone },
        });

        if (existingCustomer) {
          resolvedCustomerId = existingCustomer.id;
        } else {
          const createdCustomer = await prisma.customer.create({
            data: {
              phone: cleanPhone,
              displayName: `Sinh viên (${cleanPhone.slice(-4)})`,
            },
          });
          phoneBloomService.recordPhone(createdCustomer.phone);
          resolvedCustomerId = createdCustomer.id;
        }
      } else if (resolvedCustomerId) {
        const existing = await prisma.customer.findUnique({
          where: { id: resolvedCustomerId },
        });
        if (!existing) {
          if (phone && /^[0-9+]{9,15}$/.test(phone.trim())) {
            const cleanPhone = phone.trim();
            const custByPhone = await prisma.customer.upsert({
              where: { phone: cleanPhone },
              update: {},
              create: {
                phone: cleanPhone,
                displayName: `Sinh viên (${cleanPhone.slice(-4)})`,
              },
            });
            phoneBloomService.recordPhone(custByPhone.phone);
            resolvedCustomerId = custByPhone.id;
          } else {
            res.status(400).json({
              success: false,
              error: {
                code: 'CUSTOMER_NOT_FOUND',
                message: `Customer ID ${resolvedCustomerId} does not exist in database`,
              },
            });
            return;
          }
        }
      }

      // Coordinator can only create bookings for customers actively assigned to them
      if (isCoordinatorActor && req.user) {
        const allowed = await isCoordinatorAssignedToCustomer(req.user.id, resolvedCustomerId);
        if (!allowed) {
          res.status(403).json({
            success: false,
            error: {
              code: 'FORBIDDEN',
              message: 'Bạn chỉ có thể tạo và xử lý đơn cho khách hàng đang được gán với mình.',
            },
          });
          return;
        }
      }

      const pickupPoint = parseGeoPoint(pickupLat, pickupLng);
      const dropoffPoint = parseGeoPoint(dropoffLat, dropoffLng);

      const resolvedVehicleTier = inferVehicleTier(inputVehicleTier, volumeNum);
      const resolvedLaborCount =
        typeof laborHelperCount === 'number' && Number.isFinite(laborHelperCount)
          ? Math.max(0, Math.min(10, Math.floor(laborHelperCount)))
          : 0;
      const resolvedBulkyItems: EconomyBulkyItemInput[] = Array.isArray(bulkyItems)
        ? bulkyItems.filter(
            (item): item is EconomyBulkyItemInput =>
              Boolean(item) && typeof item.type === 'string' && typeof item.quantity === 'number' && item.quantity > 0
          )
        : [];
      const resolvedPickupAccess =
        pickupAccess && typeof pickupAccess === 'object'
          ? (pickupAccess as Partial<EconomyLocationAccess>)
          : null;
      const resolvedDropoffAccess =
        dropoffAccess && typeof dropoffAccess === 'object'
          ? (dropoffAccess as Partial<EconomyLocationAccess>)
          : null;

      const completeness = computeBookingCompleteness({
        pickupLat: pickupPoint?.latitude ?? null,
        pickupLng: pickupPoint?.longitude ?? null,
        dropoffLat: dropoffPoint?.latitude ?? null,
        dropoffLng: dropoffPoint?.longitude ?? null,
        vehicleTier: resolvedVehicleTier,
        pickupAccess: resolvedPickupAccess,
        dropoffAccess: resolvedDropoffAccess,
      });

      const isPreliminary = completeness === BookingCompleteness.INCOMPLETE;

      const pricing = await computeBookingRouteAndEconomy({
        pickupPoint,
        dropoffPoint,
        vehicleTier: resolvedVehicleTier,
        laborHelperCount: resolvedLaborCount,
        bulkyItems: resolvedBulkyItems,
        pickupAccess: resolvedPickupAccess,
        dropoffAccess: resolvedDropoffAccess,
        isPreliminary,
      });

      const createdByRole = isCoordinatorActor
        ? BookingActorRole.COORDINATOR
        : BookingActorRole.CUSTOMER;
      const initialStatus = isCoordinatorActor
        ? BookingStatus.PENDING_CUSTOMER_CONFIRM
        : BookingStatus.CREATED;
      const trimmedNote =
        typeof customerNote === 'string' && customerNote.trim() ? customerNote.trim() : null;
      const trimmedContactPhone =
        typeof contactPhone === 'string' && contactPhone.trim()
          ? contactPhone.trim()
          : typeof phone === 'string' && phone.trim()
            ? phone.trim()
            : null;

      const activeChatCoord =
        !isCoordinatorActor && resolvedCustomerId
          ? await getActiveChatCoordinatorForCustomer(resolvedCustomerId)
          : null;

      const booking = await prisma.booking.create({
        data: {
          customerId: resolvedCustomerId,
          pickupAddress: effectivePickupAddress,
          dropoffAddress: effectiveDropoffAddress,
          pickupLat: pickupPoint?.latitude ?? null,
          pickupLng: pickupPoint?.longitude ?? null,
          dropoffLat: dropoffPoint?.latitude ?? null,
          dropoffLng: dropoffPoint?.longitude ?? null,
          approachDistanceKm: pricing.approachDistanceKm,
          transitDistanceKm: pricing.transitDistanceKm,
          approachPolyline: pricing.approachPolyline,
          transitPolyline: pricing.transitPolyline,
          estimatedDurationMinutes: pricing.estimatedDurationMinutes,
          estimatedPrice: pricing.estimatedPrice,
          pricingSource: pricing.pricingSource,
          estimatedVolume: volumeNum,
          preferredTime: new Date(preferredTime),
          contactPhone: trimmedContactPhone,
          pickupPresence: resolvedPickupPresence.presence,
          dropoffPresence: resolvedDropoffPresence.presence,
          ...(resolvedPickupPresence.contact
            ? { pickupContact: resolvedPickupPresence.contact as unknown as Prisma.InputJsonValue }
            : {}),
          ...(resolvedDropoffPresence.contact
            ? { dropoffContact: resolvedDropoffPresence.contact as unknown as Prisma.InputJsonValue }
            : {}),
          rideAlong: resolvedRideAlong,
          customerNote: trimmedNote,
          packageId: typeof packageId === 'string' && packageId.trim() ? packageId.trim() : null,
          vehicleTier: resolvedVehicleTier,
          completeness,
          laborHelperCount: resolvedLaborCount,
          ...(resolvedBulkyItems.length > 0
            ? { bulkyItems: resolvedBulkyItems as unknown as Prisma.InputJsonValue }
            : {}),
          ...(resolvedPickupAccess
            ? { pickupAccess: resolvedPickupAccess as unknown as Prisma.InputJsonValue }
            : {}),
          ...(resolvedDropoffAccess
            ? { dropoffAccess: resolvedDropoffAccess as unknown as Prisma.InputJsonValue }
            : {}),
          pricingVersion: pricing.pricingVersion,
          isPreliminaryQuote: isPreliminary,
          ...(pricing.quoteBreakdown
            ? { quoteBreakdown: pricing.quoteBreakdown as unknown as Prisma.InputJsonValue }
            : {}),
          createdByRole,
          createdByCoordinatorId: isCoordinatorActor && req.user ? req.user.id : null,
          assignedCoordinatorId:
            isCoordinatorActor && req.user
              ? req.user.id
              : activeChatCoord?.coordinatorId ?? null,
          lastEditedByRole: createdByRole,
          lastEditedAt: new Date(),
          status: initialStatus,
        },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      if (isCoordinatorActor) {
        try {
          const summaryText = `Điều phối viên đã tạo tờ đơn #${booking.id.slice(0, 8)} (${
            completeness === BookingCompleteness.COMPLETE ? 'Đầy đủ thông tin' : 'Cơ bản — cần bổ sung'
          }). Vui lòng kiểm tra và xác nhận trong mục Đơn của tôi.`;
          await postBookingEventToCustomerChat({
            customerId: booking.customerId,
            bookingId: booking.id,
            summaryText,
            roomId: typeof roomId === 'string' ? roomId.trim() : undefined,
          });
        } catch (chatErr) {
          bookingLogger.warn('Failed to post booking creation event to chat', {
            bookingId: booking.id,
            error: (chatErr as Error).message,
          });
        }
      } else if (typeof roomId === 'string' && roomId.trim()) {
        try {
          const cardContent = `Mình vừa tạo tờ đơn #${booking.id.slice(0, 8)} (${
            completeness === BookingCompleteness.COMPLETE ? 'Đầy đủ thông tin' : 'Cơ bản — cần tư vấn thêm'
          }).`;
          await submitCustomerBookingToChat({
            customerId: booking.customerId,
            customerPhone: booking.customer.phone,
            customerName: booking.customer.displayName,
            bookingId: booking.id,
            content: cardContent,
            roomId: roomId.trim(),
          });
        } catch (chatErr) {
          bookingLogger.warn('Failed to submit customer booking to chat', {
            bookingId: booking.id,
            error: (chatErr as Error).message,
          });
        }
      }

      bookingLogger.info('Created booking', {
        bookingId: booking.id,
        customerId: booking.customerId,
        pricingSource: pricing.pricingSource,
        completeness,
        status: booking.status,
      });

      await notifyCoordinatorsOnBookingChange({
        action: 'CREATED',
        booking,
        notifyTitle: 'Đơn đặt lịch mới',
        notifyBody: `${booking.customer.displayName} vừa tạo đơn #${booking.id.slice(0, 8)} (${
          completeness === BookingCompleteness.COMPLETE ? 'Đầy đủ' : 'Chưa đầy đủ'
        }).`,
      });

      res.status(201).json({
        success: true,
        data: mapBookingBase(booking),
      });
    } catch (error) {
      sendRouteError(req, res, error, 'CREATE_BOOKING_FAILED');
    }
  }
);

// PATCH /api/bookings/:id/pricing
bookingRouter.patch(
  '/:id/pricing',
  authenticateToken,
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    const { id } = req.params;
    const body = (req.body || {}) as Partial<UpdateBookingPricingRequest>;

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    if (body.mode !== 'RECALCULATE' && body.mode !== 'MANUAL_OVERRIDE') {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Chế độ cập nhật giá phải là RECALCULATE hoặc MANUAL_OVERRIDE.',
        },
      });
      return;
    }

    try {
      const existing = await authorizeBookingMutationAccess(req, res, id);
      if (!existing) return;

      if (body.mode === 'RECALCULATE') {
        const pickupPoint = parseGeoPoint(
          body.pickupLat ?? existing.pickupLat,
          body.pickupLng ?? existing.pickupLng
        );
        const dropoffPoint = parseGeoPoint(
          body.dropoffLat ?? existing.dropoffLat,
          body.dropoffLng ?? existing.dropoffLng
        );

        if (!pickupPoint || !dropoffPoint) {
          res.status(400).json({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Vui lòng ghim đủ tọa độ điểm đón và điểm đến để tính lại đường đi.',
            },
          });
          return;
        }

        let preview;
        try {
          preview = await routingService.previewRouteAndQuote(pickupPoint, dropoffPoint);
        } catch (err) {
          if (err instanceof OutOfServiceAreaError) {
            res.status(400).json({
              success: false,
              error: { code: 'OUT_OF_SERVICE_AREA', message: err.message },
            });
            return;
          }
          res.status(502).json({
            success: false,
            error: {
              code: 'ROUTING_UNAVAILABLE',
              message:
                (err as Error).message ||
                'Không tìm được đường đi trên bản đồ. Vui lòng chuyển sang nhập giá thủ công.',
            },
          });
          return;
        }

        const updated = await prisma.booking.update({
          where: { id },
          data: {
            pickupLat: pickupPoint.latitude,
            pickupLng: pickupPoint.longitude,
            dropoffLat: dropoffPoint.latitude,
            dropoffLng: dropoffPoint.longitude,
            pickupAddress:
              typeof body.pickupAddress === 'string' && body.pickupAddress.trim()
                ? body.pickupAddress.trim()
                : existing.pickupAddress,
            dropoffAddress:
              typeof body.dropoffAddress === 'string' && body.dropoffAddress.trim()
                ? body.dropoffAddress.trim()
                : existing.dropoffAddress,
            approachDistanceKm: preview.quote.approachRouteDistanceKm ?? 0,
            transitDistanceKm: preview.quote.transitRouteDistanceKm,
            approachPolyline: preview.approachPolyline ?? null,
            transitPolyline: preview.transitPolyline ?? null,
            estimatedDurationMinutes: preview.estimatedDurationMinutes ?? null,
            estimatedPrice: preview.quote.estimatedTotalFee,
            finalPrice: preview.quote.estimatedTotalFee,
            pricingSource: PricingSource.COORDINATOR_RECALCULATED,
            pricingNote: body.pricingNote?.trim() || null,
          },
          include: {
            customer: true,
            assignedCoordinator: { select: { id: true, displayName: true } },
          },
        });

        await notifyCoordinatorsOnBookingChange({
          action: 'PRICED',
          booking: updated,
        });

        res.json({ success: true, data: mapBookingBase(updated) });
        return;
      }

      // MANUAL_OVERRIDE
      const finalPriceNum = Number(body.finalPrice);
      if (!Number.isFinite(finalPriceNum) || finalPriceNum < 0) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Giá chốt thủ công phải là số không âm.',
          },
        });
        return;
      }

      const updated = await prisma.booking.update({
        where: { id },
        data: {
          finalPrice: Math.round(finalPriceNum),
          pricingSource: PricingSource.MANUAL_OVERRIDE,
          pricingNote: body.pricingNote?.trim() || existing.pricingNote,
        },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      bookingLogger.info('Updated booking pricing', {
        bookingId: updated.id,
        finalPrice: updated.finalPrice,
        pricingSource: updated.pricingSource,
      });

      await notifyCoordinatorsOnBookingChange({
        action: 'PRICED',
        booking: updated,
      });

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      sendRouteError(req, res, error, 'UPDATE_PRICING_FAILED');
    }
  }
);

/**
 * Authorizes mutation operations on a booking (document, confirm, pricing, dispatch, cancel).
 * For coordinators:
 * - Enforces exclusive ownership via `Booking.assignedCoordinatorId`.
 * - If `assignedCoordinatorId` is null (e.g. customer full-mode e-commerce booking),
 *   checks that no other coordinator is ACTIVE on the customer's support chat and
 *   atomically auto-claims the booking for the acting coordinator.
 */
async function authorizeBookingMutationAccess(
  req: AuthenticatedRequest,
  res: Response,
  bookingId: string
) {
  if (!UUID_REGEX.test(bookingId)) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
    });
    return null;
  }

  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: true,
      assignedCoordinator: { select: { id: true, displayName: true } },
    },
  });

  if (!existing) {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Không tìm thấy đơn đặt lịch yêu cầu.' },
    });
    return null;
  }

  const user = req.user!;
  if (user.role === 'customer' && existing.customerId !== user.id) {
    res.status(403).json({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền thao tác trên đơn đặt lịch của khách hàng khác.',
      },
    });
    return null;
  }

  if (user.role === 'coordinator') {
    if (existing.assignedCoordinatorId && existing.assignedCoordinatorId !== user.id) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Đơn đặt lịch này đang thuộc điều phối viên khác phụ trách.',
        },
      });
      return null;
    }

    if (!existing.assignedCoordinatorId) {
      const activeChatCoord = await getActiveChatCoordinatorForCustomer(existing.customerId);
      if (activeChatCoord && activeChatCoord.coordinatorId !== user.id) {
        res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'Khách hàng của đơn này đang được điều phối viên khác phụ trách.',
          },
        });
        return null;
      }

      const claimed = await prisma.booking.updateMany({
        where: { id: existing.id, assignedCoordinatorId: null },
        data: { assignedCoordinatorId: user.id },
      });

      if (claimed.count === 0) {
        const latest = await prisma.booking.findUnique({
          where: { id: existing.id },
          select: { assignedCoordinatorId: true },
        });
        if (latest?.assignedCoordinatorId && latest.assignedCoordinatorId !== user.id) {
          res.status(409).json({
            success: false,
            error: {
              code: 'BOOKING_ALREADY_CLAIMED',
              message: 'Đơn đặt lịch vừa được điều phối viên khác nhận xử lý.',
            },
          });
          return null;
        }
      }

      existing.assignedCoordinatorId = user.id;
    }
  }

  return existing;
}

// POST /api/bookings/:id/claim
bookingRouter.post(
  '/:id/claim',
  authenticateToken,
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    const { id } = req.params;
    const user = req.user!;

    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    try {
      const existing = await prisma.booking.findUnique({
        where: { id },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      if (!existing) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Không tìm thấy đơn đặt lịch yêu cầu.' },
        });
        return;
      }

      if (existing.status === 'CANCELLED' || existing.status === 'CONVERTED') {
        res.status(409).json({
          success: false,
          error: {
            code: 'STATE_TRANSITION_ERROR',
            message: 'Không thể nhận xử lý đơn ở trạng thái đã hoàn tất hoặc đã hủy.',
          },
        });
        return;
      }

      if (existing.assignedCoordinatorId === user.id) {
        res.json({ success: true, data: mapBookingBase(existing) });
        return;
      }

      if (existing.assignedCoordinatorId && existing.assignedCoordinatorId !== user.id) {
        res.status(409).json({
          success: false,
          error: {
            code: 'BOOKING_ALREADY_CLAIMED',
            message: `Đơn đặt lịch đã được ${existing.assignedCoordinator?.displayName ?? 'điều phối viên khác'} nhận xử lý.`,
          },
        });
        return;
      }

      const activeChatCoord = await getActiveChatCoordinatorForCustomer(existing.customerId);
      if (activeChatCoord && activeChatCoord.coordinatorId !== user.id) {
        res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: `Khách hàng đang được ${activeChatCoord.displayName} phụ trách trên phòng chat.`,
          },
        });
        return;
      }

      const claimed = await prisma.booking.updateMany({
        where: { id, assignedCoordinatorId: null },
        data: { assignedCoordinatorId: user.id },
      });

      if (claimed.count === 0) {
        res.status(409).json({
          success: false,
          error: {
            code: 'BOOKING_ALREADY_CLAIMED',
            message: 'Đơn đặt lịch vừa được điều phối viên khác nhận xử lý.',
          },
        });
        return;
      }

      const updated = await prisma.booking.findUniqueOrThrow({
        where: { id },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      try {
        await ensureCoordinatorClaimedCustomerRoom(updated.customerId, user.id);
        await postBookingEventToCustomerChat({
          customerId: updated.customerId,
          bookingId: updated.id,
          summaryText: `Điều phối viên đã tiếp nhận xử lý đơn #${updated.id.slice(0, 8)}.`,
        });
      } catch (chatErr) {
        bookingLogger.warn('Failed to claim customer chat room on booking claim', {
          bookingId: updated.id,
          coordinatorId: user.id,
          error: (chatErr as Error).message,
        });
      }

      await notifyCoordinatorsOnBookingChange({
        action: 'CLAIMED',
        booking: updated,
      });

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      sendRouteError(req, res, error, 'CLAIM_BOOKING_FAILED');
    }
  }
);

// PATCH /api/bookings/:id/document
bookingRouter.patch(
  '/:id/document',
  authenticateToken,
  requireRoles('customer', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    try {
      const existing = await authorizeBookingMutationAccess(req, res, req.params.id);
      if (!existing) return;

      if (existing.status === 'CONVERTED' || existing.status === 'CANCELLED') {
        res.status(409).json({
          success: false,
          error: {
            code: 'STATE_TRANSITION_ERROR',
            message: 'Không thể chỉnh sửa tờ đơn đã hủy hoặc đã chuyển thành công việc.',
          },
        });
        return;
      }

      const body = (req.body || {}) as UpdateBookingDocumentRequest;
      const details: Array<{ field: string; message: string }> = [];

      const nextPickupAddress =
        typeof body.pickupAddress === 'string' ? body.pickupAddress.trim() : existing.pickupAddress;
      const nextDropoffAddress =
        typeof body.dropoffAddress === 'string' ? body.dropoffAddress.trim() : existing.dropoffAddress;

      if (!nextPickupAddress) {
        details.push({ field: 'pickupAddress', message: 'Pickup address is required' });
      } else if (isLikelyOutsideDaNangAddress(nextPickupAddress)) {
        details.push({
          field: 'pickupAddress',
          message: 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.',
        });
      }

      if (!nextDropoffAddress) {
        details.push({ field: 'dropoffAddress', message: 'Dropoff address is required' });
      } else if (isLikelyOutsideDaNangAddress(nextDropoffAddress)) {
        details.push({
          field: 'dropoffAddress',
          message: 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.',
        });
      }

      const rawPickupLat = body.pickupLat !== undefined ? body.pickupLat : existing.pickupLat;
      const rawPickupLng = body.pickupLng !== undefined ? body.pickupLng : existing.pickupLng;
      const rawDropoffLat = body.dropoffLat !== undefined ? body.dropoffLat : existing.dropoffLat;
      const rawDropoffLng = body.dropoffLng !== undefined ? body.dropoffLng : existing.dropoffLng;

      const pickupPoint = parseGeoPoint(rawPickupLat, rawPickupLng);
      const dropoffPoint = parseGeoPoint(rawDropoffLat, rawDropoffLng);

      if (pickupPoint && !isWithinDaNangBounds(pickupPoint)) {
        details.push({
          field: 'pickupAddress',
          message: 'Tọa độ điểm đón nằm ngoài khu vực TP. Đà Nẵng.',
        });
      }
      if (dropoffPoint && !isWithinDaNangBounds(dropoffPoint)) {
        details.push({
          field: 'dropoffAddress',
          message: 'Tọa độ điểm đến nằm ngoài khu vực TP. Đà Nẵng.',
        });
      }

      const nextVolume =
        body.estimatedVolume !== undefined ? Number(body.estimatedVolume) : Number(existing.estimatedVolume);
      if (isNaN(nextVolume) || nextVolume <= 0) {
        details.push({ field: 'estimatedVolume', message: 'Estimated volume must be greater than 0' });
      } else if (nextVolume > 50) {
        details.push({ field: 'estimatedVolume', message: 'Estimated volume cannot exceed 50 m³' });
      }

      let nextPreferredTime = existing.preferredTime;
      if (body.preferredTime !== undefined) {
        const parsedTime = new Date(body.preferredTime);
        if (isNaN(parsedTime.getTime())) {
          details.push({
            field: 'preferredTime',
            message: 'Preferred time must be a valid ISO 8601 date string',
          });
        } else {
          const minAllowed = Date.now() + 2 * 60 * 60 * 1000 - 2 * 60 * 1000;
          if (parsedTime.getTime() < minAllowed) {
            details.push({
              field: 'preferredTime',
              message: 'Preferred time must be at least 2 hours in advance',
            });
          } else {
            nextPreferredTime = parsedTime;
          }
        }
      }

      const nextContactPhone =
        body.contactPhone !== undefined
          ? body.contactPhone?.trim() || null
          : existing.contactPhone;
      if (nextContactPhone && !/^[0-9+]{9,15}$/.test(nextContactPhone)) {
        details.push({
          field: 'contactPhone',
          message: 'Số điện thoại liên hệ không hợp lệ (9 đến 15 chữ số).',
        });
      }

      const nextPickupPresence = resolveEndpointPresenceInput({
        endpoint: 'pickup',
        rawPresence: body.pickupPresence,
        rawContact: body.pickupContact,
        fallbackPresence: (existing.pickupPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
        fallbackContact: (existing.pickupContact as unknown as EndpointContact | null) ?? null,
        details,
      });
      const nextDropoffPresence = resolveEndpointPresenceInput({
        endpoint: 'dropoff',
        rawPresence: body.dropoffPresence,
        rawContact: body.dropoffContact,
        fallbackPresence: (existing.dropoffPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
        fallbackContact: (existing.dropoffContact as unknown as EndpointContact | null) ?? null,
        details,
      });
      const nextRideAlong =
        body.rideAlong !== undefined ? Boolean(body.rideAlong) : Boolean(existing.rideAlong);

      if (details.length > 0) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid booking document input', details },
        });
        return;
      }

      const nextVehicleTier = inferVehicleTier(
        body.vehicleTier !== undefined ? body.vehicleTier : existing.vehicleTier,
        nextVolume
      );
      const nextLaborCount =
        body.laborHelperCount !== undefined
          ? Math.max(0, Math.min(10, Math.floor(Number(body.laborHelperCount) || 0)))
          : existing.laborHelperCount;
      const nextBulkyItems: EconomyBulkyItemInput[] =
        body.bulkyItems !== undefined
          ? Array.isArray(body.bulkyItems)
            ? body.bulkyItems.filter(
                (i): i is EconomyBulkyItemInput =>
                  Boolean(i) && typeof i.type === 'string' && typeof i.quantity === 'number' && i.quantity > 0
              )
            : []
          : Array.isArray(existing.bulkyItems)
            ? (existing.bulkyItems as unknown as EconomyBulkyItemInput[])
            : [];
      const nextPickupAccess =
        body.pickupAccess !== undefined
          ? (body.pickupAccess as Partial<EconomyLocationAccess> | null)
          : (existing.pickupAccess as Partial<EconomyLocationAccess> | null);
      const nextDropoffAccess =
        body.dropoffAccess !== undefined
          ? (body.dropoffAccess as Partial<EconomyLocationAccess> | null)
          : (existing.dropoffAccess as Partial<EconomyLocationAccess> | null);

      const completeness = computeBookingCompleteness({
        pickupLat: pickupPoint?.latitude ?? null,
        pickupLng: pickupPoint?.longitude ?? null,
        dropoffLat: dropoffPoint?.latitude ?? null,
        dropoffLng: dropoffPoint?.longitude ?? null,
        vehicleTier: nextVehicleTier,
        pickupAccess: nextPickupAccess,
        dropoffAccess: nextDropoffAccess,
      });

      const isPreliminary = completeness === BookingCompleteness.INCOMPLETE;

      const pricing = await computeBookingRouteAndEconomy({
        pickupPoint,
        dropoffPoint,
        vehicleTier: nextVehicleTier,
        laborHelperCount: nextLaborCount,
        bulkyItems: nextBulkyItems,
        pickupAccess: nextPickupAccess,
        dropoffAccess: nextDropoffAccess,
        isPreliminary,
      });

      const user = req.user!;
      const actorRole =
        user.role === 'coordinator' ? BookingActorRole.COORDINATOR : BookingActorRole.CUSTOMER;
      const currentStatus = existing.status as BookingStatus;
      let nextStatus = currentStatus;

      if (actorRole === BookingActorRole.COORDINATOR && currentStatus !== BookingStatus.PENDING_CUSTOMER_CONFIRM) {
        const check = canTransitionBooking(
          currentStatus,
          BookingStatus.PENDING_CUSTOMER_CONFIRM,
          actorRole
        );
        if (check.allowed) nextStatus = BookingStatus.PENDING_CUSTOMER_CONFIRM;
      } else if (actorRole === BookingActorRole.CUSTOMER && currentStatus !== BookingStatus.CREATED) {
        const check = canTransitionBooking(currentStatus, BookingStatus.CREATED, actorRole);
        if (check.allowed) nextStatus = BookingStatus.CREATED;
      }

      const nextNote =
        body.customerNote !== undefined ? body.customerNote?.trim() || null : existing.customerNote;
      const nextPackageId =
        body.packageId !== undefined ? body.packageId?.trim() || null : existing.packageId;

      const updated = await prisma.booking.update({
        where: { id: existing.id },
        data: {
          pickupAddress: nextPickupAddress,
          dropoffAddress: nextDropoffAddress,
          pickupLat: pickupPoint?.latitude ?? null,
          pickupLng: pickupPoint?.longitude ?? null,
          dropoffLat: dropoffPoint?.latitude ?? null,
          dropoffLng: dropoffPoint?.longitude ?? null,
          approachDistanceKm: pricing.approachDistanceKm,
          transitDistanceKm: pricing.transitDistanceKm,
          approachPolyline: pricing.approachPolyline,
          transitPolyline: pricing.transitPolyline,
          estimatedDurationMinutes: pricing.estimatedDurationMinutes,
          estimatedPrice: pricing.estimatedPrice,
          pricingSource: pricing.pricingSource,
          estimatedVolume: nextVolume,
          preferredTime: nextPreferredTime,
          contactPhone: nextContactPhone,
          pickupPresence: nextPickupPresence.presence,
          dropoffPresence: nextDropoffPresence.presence,
          pickupContact: nextPickupPresence.contact
            ? (nextPickupPresence.contact as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          dropoffContact: nextDropoffPresence.contact
            ? (nextDropoffPresence.contact as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          rideAlong: nextRideAlong,
          customerNote: nextNote,
          packageId: nextPackageId,
          vehicleTier: nextVehicleTier,
          completeness,
          laborHelperCount: nextLaborCount,
          bulkyItems:
            nextBulkyItems.length > 0
              ? (nextBulkyItems as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
          pickupAccess: nextPickupAccess
            ? (nextPickupAccess as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          dropoffAccess: nextDropoffAccess
            ? (nextDropoffAccess as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          pricingVersion: pricing.pricingVersion,
          isPreliminaryQuote: isPreliminary,
          quoteBreakdown: pricing.quoteBreakdown
            ? (pricing.quoteBreakdown as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          lastEditedByRole: actorRole,
          lastEditedAt: new Date(),
          status: nextStatus,
        },
        include: { customer: true },
      });

      try {
        const actorLabel =
          actorRole === BookingActorRole.COORDINATOR ? 'Điều phối viên' : 'Khách hàng';
        const statusHint =
          nextStatus === BookingStatus.PENDING_CUSTOMER_CONFIRM
            ? 'Đang chờ khách hàng kiểm tra và xác nhận.'
            : 'Đang chờ điều phối viên kiểm tra và xác nhận.';
        await postBookingEventToCustomerChat({
          customerId: updated.customerId,
          bookingId: updated.id,
          summaryText: `${actorLabel} đã cập nhật tờ đơn #${updated.id.slice(0, 8)} (${
            completeness === BookingCompleteness.COMPLETE ? 'Đầy đủ thông tin' : 'Cơ bản — cần bổ sung'
          }). ${statusHint}`,
          roomId: body.roomId,
          ensureQueue: actorRole === BookingActorRole.CUSTOMER,
        });
      } catch (chatErr) {
        bookingLogger.warn('Failed to post booking update event to chat', {
          bookingId: updated.id,
          error: (chatErr as Error).message,
        });
      }

      await notifyCoordinatorsOnBookingChange({
        action: 'UPDATED',
        booking: updated,
        ...(actorRole === BookingActorRole.CUSTOMER
          ? {
              notifyTitle: 'Khách vừa cập nhật đơn',
              notifyBody: `${updated.customer.displayName} vừa cập nhật tờ đơn #${updated.id.slice(0, 8)}.`,
            }
          : {}),
      });

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      sendRouteError(req, res, error, 'UPDATE_BOOKING_DOCUMENT_FAILED');
    }
  }
);

// PATCH /api/bookings/:id/dropoff-presence (Coordinator update during active job)
bookingRouter.patch(
  '/:id/dropoff-presence',
  authenticateToken,
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    try {
      const existing = await prisma.booking.findUnique({
        where: { id: req.params.id },
        include: { customer: true },
      });
      if (!existing) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Booking not found' },
        });
        return;
      }

      const details: Array<{ field: string; message: string }> = [];
      const body = (req.body || {}) as {
        dropoffPresence?: unknown;
        dropoffContact?: unknown;
      };
      const nextDropoff = resolveEndpointPresenceInput({
        endpoint: 'dropoff',
        rawPresence: body.dropoffPresence,
        rawContact: body.dropoffContact,
        fallbackPresence: (existing.dropoffPresence as EndpointPresence) ?? EndpointPresence.CUSTOMER,
        fallbackContact: (existing.dropoffContact as unknown as EndpointContact | null) ?? null,
        details,
      });

      if (details.length > 0) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid dropoff presence input', details },
        });
        return;
      }

      const updated = await prisma.booking.update({
        where: { id: existing.id },
        data: {
          dropoffPresence: nextDropoff.presence,
          dropoffContact: nextDropoff.contact
            ? (nextDropoff.contact as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
        },
        include: { customer: true, assignedCoordinator: { select: { id: true, displayName: true } } },
      });

      await notifyCoordinatorsOnBookingChange({
        action: 'UPDATED',
        booking: updated,
      });

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      sendRouteError(req, res, error, 'UPDATE_DROPOFF_PRESENCE_FAILED');
    }
  }
);

// POST /api/bookings/:id/confirm
bookingRouter.post(
  '/:id/confirm',
  authenticateToken,
  requireRoles('customer', 'coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<BookingModel>>) => {
    try {
      const existing = await authorizeBookingMutationAccess(req, res, req.params.id);
      if (!existing) return;

      const user = req.user!;
      const actorRole =
        user.role === 'coordinator' ? BookingActorRole.COORDINATOR : BookingActorRole.CUSTOMER;
      const transition = canTransitionBooking(
        existing.status as BookingStatus,
        BookingStatus.CONFIRMED,
        actorRole
      );

      if (!transition.allowed) {
        res.status(409).json({
          success: false,
          error: {
            code: 'STATE_TRANSITION_ERROR',
            message:
              transition.reason ||
              'Không thể xác nhận đơn ở trạng thái hiện tại với vai trò của bạn.',
          },
        });
        return;
      }

      const now = new Date();
      const body = (req.body || {}) as ConfirmBookingRequest;
      const lockedFinalPrice = existing.finalPrice ?? existing.estimatedPrice ?? null;
      const updated = await prisma.booking.update({
        where: { id: existing.id },
        data: {
          status: BookingStatus.CONFIRMED,
          ...(lockedFinalPrice != null ? { finalPrice: lockedFinalPrice } : {}),
          ...(actorRole === BookingActorRole.CUSTOMER
            ? { customerConfirmedAt: now }
            : {
                coordinatorConfirmedAt: now,
                ...(existing.assignedCoordinatorId ? {} : { assignedCoordinatorId: user.id }),
              }),
        },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      if (actorRole === BookingActorRole.COORDINATOR) {
        try {
          await ensureCoordinatorClaimedCustomerRoom(updated.customerId, user.id);
        } catch (chatErr) {
          bookingLogger.warn('Failed to claim customer chat room on booking confirm', {
            bookingId: updated.id,
            coordinatorId: user.id,
            error: (chatErr as Error).message,
          });
        }
      }

      await notifyCoordinatorsOnBookingChange({
        action: 'CONFIRMED',
        booking: updated,
        ...(actorRole === BookingActorRole.CUSTOMER
          ? {
              notifyTitle: 'Khách hàng đã xác nhận đơn',
              notifyBody: `${updated.customer.displayName} đã xác nhận đơn #${updated.id.slice(0, 8)}. Sẵn sàng điều phối.`,
            }
          : {}),
      });

      try {
        const actorLabel =
          actorRole === BookingActorRole.COORDINATOR ? 'Điều phối viên' : 'Khách hàng';
        await postBookingEventToCustomerChat({
          customerId: updated.customerId,
          bookingId: updated.id,
          summaryText: `${actorLabel} đã xác nhận chốt tờ đơn #${updated.id.slice(0, 8)}. Đơn sẵn sàng điều phối.`,
          roomId: body.roomId,
        });
      } catch (chatErr) {
        bookingLogger.warn('Failed to post booking confirmation event to chat', {
          bookingId: updated.id,
          error: (chatErr as Error).message,
        });
      }

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      sendRouteError(req, res, error, 'CONFIRM_BOOKING_FAILED');
    }
  }
);

// POST /api/bookings/:id/dispatch
bookingRouter.post(
  '/:id/dispatch',
  authenticateToken,
  requireRoles('coordinator'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<DispatchBookingResponse>>) => {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    try {
      const existing = await authorizeBookingMutationAccess(req, res, id);
      if (!existing) return;

      const body = (req.body || {}) as DispatchBookingRequest;
      const job = await dispatchBookingToJob(id, body);
      const updatedBooking = await prisma.booking.findUnique({
        where: { id },
        include: {
          customer: true,
          assignedCoordinator: { select: { id: true, displayName: true } },
        },
      });

      res.status(201).json({
        success: true,
        data: {
          booking: mapBookingBase(updatedBooking!),
          job,
        },
      });
      if (updatedBooking) {
        void notifyCoordinatorsOnBookingChange({
          action: 'DISPATCHED',
          booking: updatedBooking,
        });
      }
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      sendRouteError(req, res, error, 'DISPATCH_BOOKING_FAILED');
    }
  }
);

// POST /api/bookings/:id/report-delay — Customer reports vehicle has not arrived at pickup
bookingRouter.post(
  '/:id/report-delay',
  authenticateToken,
  requireRoles('customer'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<{ reportedAt: string }>>) => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã đơn đặt lịch không đúng định dạng UUID.' },
      });
      return;
    }

    try {
      const body = (req.body || {}) as CustomerReportDelayRequest;
      const updated = await reportCustomerDelay(id, req.user!, body);
      res.json({
        success: true,
        data: {
          reportedAt: (updated.customerDelayReportedAt ?? new Date()).toISOString(),
        },
      });
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      sendRouteError(req, res, error, 'REPORT_DELAY_FAILED');
    }
  }
);

// POST /api/bookings/:id/adjustments/:adjId/respond — Customer confirms or disputes a price adjustment
bookingRouter.post(
  '/:id/adjustments/:adjId/respond',
  authenticateToken,
  requireRoles('customer'),
  async (req: AuthenticatedRequest, res: Response<ApiResponse<PriceAdjustmentModel>>) => {
    const id = req.params.id as string;
    const adjId = req.params.adjId as string;
    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(adjId)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Mã không đúng định dạng UUID.' },
      });
      return;
    }

    try {
      const body = (req.body || {}) as CustomerRespondAdjustmentRequest;
      if (body.action !== 'CONFIRM' && body.action !== 'DISPUTE') {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'action phải là CONFIRM hoặc DISPUTE' },
        });
        return;
      }

      const data = await customerRespondAdjustment(id, adjId, req.user!.id, body);
      res.json({ success: true, data });
    } catch (error) {
      if (error instanceof JobMutationError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      sendRouteError(req, res, error, 'RESPOND_ADJUSTMENT_FAILED');
    }
  }
);
