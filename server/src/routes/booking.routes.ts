import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  BookingModel,
  BookingStatus,
  CancelBookingRequest,
  CancelBookingResponse,
  CustomerBookingDetailDto,
  CustomerBookingTrackingDto,
  CustomerBookingTrackingPhase,
  JobStatus,
  PricingSource,
  UpdateBookingPricingRequest,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { phoneBloomService } from '../services/phone-bloom.service';
import { parseGeoPoint, routingService } from '../services/routing.service';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireRoles,
} from '../middlewares/auth.middleware';

export const bookingRouter = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_BOOKING_STATUSES: BookingStatus[] = ['CREATED', 'CONFIRMED', 'CANCELLED', 'CONVERTED'];

function resolveTracking(booking: {
  status: string;
  job?: {
    status: string;
    scheduledAt: Date;
    pickupCheckinAt: Date | null;
    deliveryAt: Date | null;
    assignedStaff?: {
      displayName: string;
      phone: string;
    } | null;
    completionReceipt?: {
      confirmedByName: string;
      confirmedAt: Date;
      note: string | null;
      signature?: {
        signerName: string;
        signedAt: Date;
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
  } else if (booking.status === 'CONFIRMED') {
    phase = 'CONFIRMED';
    phaseLabel = 'Đã xác nhận lịch';
  } else if (booking.status === 'CONVERTED') {
    if (job?.status === 'COMPLETED') {
      phase = 'COMPLETED';
      phaseLabel = 'Đã hoàn tất bàn giao';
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
    jobStatus: (job?.status as JobStatus) ?? null,
    scheduledAt: job?.scheduledAt ? job.scheduledAt.toISOString() : null,
    pickupCheckinAt: job?.pickupCheckinAt ? job.pickupCheckinAt.toISOString() : null,
    deliveryAt: job?.deliveryAt ? job.deliveryAt.toISOString() : null,
    assignedStaff: job?.assignedStaff
      ? {
          displayName: job.assignedStaff.displayName,
          phone: job.assignedStaff.phone,
        }
      : null,
    completionReceipt: job?.completionReceipt
      ? {
          confirmedByName: job.completionReceipt.confirmedByName,
          confirmedAt: job.completionReceipt.confirmedAt.toISOString(),
          note: job.completionReceipt.note,
          signerName: job.completionReceipt.signature?.signerName ?? null,
          signedAt: job.completionReceipt.signature?.signedAt
            ? job.completionReceipt.signature.signedAt.toISOString()
            : null,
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
  estimatedPrice: number | null;
  finalPrice: number | null;
  pricingSource: string;
  pricingNote: string | null;
  estimatedVolume: unknown;
  preferredTime: Date;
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
    estimatedPrice: b.estimatedPrice ?? null,
    finalPrice: b.finalPrice ?? null,
    pricingSource: b.pricingSource as PricingSource,
    pricingNote: b.pricingNote ?? null,
    estimatedVolume: Number(b.estimatedVolume),
    preferredTime: b.preferredTime.toISOString(),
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
  job?: Parameters<typeof resolveTracking>[0]['job'];
}): CustomerBookingDetailDto {
  return {
    ...mapBookingBase(b),
    tracking: resolveTracking(b),
  };
}

const bookingInclude = {
  customer: true,
  job: {
    include: {
      assignedStaff: true,
      completionReceipt: {
        include: {
          signature: true,
        },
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
        include: bookingInclude,
        orderBy: { createdAt: 'desc' },
      });

      res.json({
        success: true,
        data: bookings.map(mapBookingDetail),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'FETCH_BOOKINGS_FAILED', message: (error as Error).message },
      });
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
        include: bookingInclude,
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
      res.status(500).json({
        success: false,
        error: { code: 'FETCH_BOOKING_FAILED', message: (error as Error).message },
      });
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
      const booking = await prisma.booking.findUnique({ where: { id } });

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
            message: 'Bạn không có quyền hủy đơn đặt lịch của khách hàng khác.',
          },
        });
        return;
      }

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
      res.status(500).json({
        success: false,
        error: { code: 'CANCEL_BOOKING_FAILED', message: (error as Error).message },
      });
    }
  }
);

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
      pickupAddress,
      dropoffAddress,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      estimatedVolume,
      preferredTime,
      customerNote,
    } = req.body;

    const authenticatedCustomerId = req.user?.role === 'customer' ? req.user.id : undefined;
    const details: Array<{ field: string; message: string }> = [];

    if (!pickupAddress || typeof pickupAddress !== 'string' || !pickupAddress.trim()) {
      details.push({ field: 'pickupAddress', message: 'Pickup address is required' });
    }

    if (!dropoffAddress || typeof dropoffAddress !== 'string' || !dropoffAddress.trim()) {
      details.push({ field: 'dropoffAddress', message: 'Dropoff address is required' });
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

    if (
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

      let finalPickupAddress = pickupAddress.trim();
      if (customerNote && typeof customerNote === 'string' && customerNote.trim()) {
        const trimmedNote = customerNote.trim();
        if (!finalPickupAddress.includes(trimmedNote)) {
          finalPickupAddress = `${finalPickupAddress} [Ghi chú: ${trimmedNote}]`;
        }
      }

      const pickupPoint = parseGeoPoint(pickupLat, pickupLng);
      const dropoffPoint = parseGeoPoint(dropoffLat, dropoffLng);

      let approachDistanceKm: number | null = null;
      let transitDistanceKm: number | null = null;
      let estimatedPrice: number | null = null;
      let pricingSource: PricingSource = PricingSource.PENDING_MANUAL;

      if (pickupPoint && dropoffPoint) {
        const computed = await routingService.tryComputeQuoteForBooking(pickupPoint, dropoffPoint);
        if (computed) {
          approachDistanceKm = computed.quote.approachRouteDistanceKm ?? 0;
          transitDistanceKm = computed.quote.transitRouteDistanceKm;
          estimatedPrice = computed.quote.estimatedTotalFee;
          pricingSource = PricingSource.MAP_ESTIMATE;
        }
      }

      const booking = await prisma.booking.create({
        data: {
          customerId: resolvedCustomerId,
          pickupAddress: finalPickupAddress,
          dropoffAddress: dropoffAddress.trim(),
          pickupLat: pickupPoint?.latitude ?? null,
          pickupLng: pickupPoint?.longitude ?? null,
          dropoffLat: dropoffPoint?.latitude ?? null,
          dropoffLng: dropoffPoint?.longitude ?? null,
          approachDistanceKm,
          transitDistanceKm,
          estimatedPrice,
          pricingSource,
          estimatedVolume: volumeNum,
          preferredTime: new Date(preferredTime),
        },
        include: { customer: true },
      });

      res.status(201).json({
        success: true,
        data: mapBookingBase(booking),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'CREATE_BOOKING_FAILED', message: (error as Error).message },
      });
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
      const existing = await prisma.booking.findUnique({
        where: { id },
        include: { customer: true },
      });

      if (!existing) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Không tìm thấy đơn đặt lịch yêu cầu.' },
        });
        return;
      }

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
            estimatedPrice: preview.quote.estimatedTotalFee,
            finalPrice: preview.quote.estimatedTotalFee,
            pricingSource: PricingSource.COORDINATOR_RECALCULATED,
            pricingNote: body.pricingNote?.trim() || null,
          },
          include: { customer: true },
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
        include: { customer: true },
      });

      res.json({ success: true, data: mapBookingBase(updated) });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: { code: 'UPDATE_PRICING_FAILED', message: (error as Error).message },
      });
    }
  }
);
