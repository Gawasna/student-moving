import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  JobModel,
  JobStatus,
  ItemInspectionModel,
  InspectionCheckpoint,
  ItemCondition,
  StaffRole,
  canTransitionJob,
  canAssignStaffToJob
} from '@student-moving/shared';
import { prisma } from '../db/prisma';

export const jobRouter = Router();

// GET /api/jobs
jobRouter.get('/', async (req: Request, res: Response<ApiResponse<JobModel[]>>) => {
  const staffId = req.query.staffId as string;

  try {
    const jobs = await prisma.job.findMany({
      where: staffId ? { assignedStaffId: staffId } : undefined,
      include: {
        booking: { include: { customer: true } },
        assignedStaff: true,
        items: { include: { inspections: true } },
        evidences: true,
        completionReceipt: { include: { signature: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mapped: JobModel[] = jobs.map((j: any) => ({
      id: j.id,
      bookingId: j.bookingId,
      assignedStaffId: j.assignedStaffId,
      scheduledAt: j.scheduledAt.toISOString(),
      status: j.status,
      version: j.version,
      pickupCheckinAt: j.pickupCheckinAt ? j.pickupCheckinAt.toISOString() : null,
      deliveryAt: j.deliveryAt ? j.deliveryAt.toISOString() : null,
      abandonedReason: j.abandonedReason,
      createdAt: j.createdAt.toISOString(),
      updatedAt: j.updatedAt.toISOString(),
      booking: {
        id: j.booking.id,
        customerId: j.booking.customerId,
        pickupAddress: j.booking.pickupAddress,
        dropoffAddress: j.booking.dropoffAddress,
        estimatedVolume: Number(j.booking.estimatedVolume),
        preferredTime: j.booking.preferredTime.toISOString(),
        status: j.booking.status,
        createdAt: j.booking.createdAt.toISOString(),
        updatedAt: j.booking.updatedAt.toISOString(),
        customer: {
          id: j.booking.customer.id,
          phone: j.booking.customer.phone,
          displayName: j.booking.customer.displayName,
          createdAt: j.booking.customer.createdAt.toISOString(),
          updatedAt: j.booking.customer.updatedAt.toISOString(),
        },
      },
      assignedStaff: {
        id: j.assignedStaff.id,
        phone: j.assignedStaff.phone,
        displayName: j.assignedStaff.displayName,
        status: j.assignedStaff.status,
        createdAt: j.assignedStaff.createdAt.toISOString(),
        updatedAt: j.assignedStaff.updatedAt.toISOString(),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items: j.items.map((i: any) => ({
        id: i.id,
        jobId: i.jobId,
        name: i.name,
        quantity: i.quantity,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inspections: i.inspections.map((insp: any) => ({
          id: insp.id,
          itemId: insp.itemId,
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
      evidences: j.evidences.map((e: any) => ({
        id: e.id,
        jobId: e.jobId,
        itemId: e.itemId,
        type: e.type,
        storageKey: e.storageKey,
        mimeType: e.mimeType,
        fileSize: Number(e.fileSize),
        capturedAt: e.capturedAt.toISOString(),
        latitude: e.latitude ? Number(e.latitude) : null,
        longitude: e.longitude ? Number(e.longitude) : null,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
    }));

    res.json({ success: true, data: mapped });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'FETCH_JOBS_FAILED', message: (error as Error).message },
    });
  }
});

// GET /api/jobs/:id
jobRouter.get('/:id', async (req: Request, res: Response<ApiResponse<JobModel>>) => {
  const { id } = req.params;

  try {
    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        booking: { include: { customer: true } },
        assignedStaff: true,
        items: { include: { inspections: true } },
        evidences: true,
        completionReceipt: { include: { signature: true } },
      },
    });

    if (!job) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: `Job ${id} not found` },
      });
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const j: any = job;
    const mapped: JobModel = {
      id: j.id,
      bookingId: j.bookingId,
      assignedStaffId: j.assignedStaffId,
      scheduledAt: j.scheduledAt.toISOString(),
      status: j.status,
      version: j.version,
      pickupCheckinAt: j.pickupCheckinAt ? j.pickupCheckinAt.toISOString() : null,
      deliveryAt: j.deliveryAt ? j.deliveryAt.toISOString() : null,
      abandonedReason: j.abandonedReason,
      createdAt: j.createdAt.toISOString(),
      updatedAt: j.updatedAt.toISOString(),
      booking: {
        id: j.booking.id,
        customerId: j.booking.customerId,
        pickupAddress: j.booking.pickupAddress,
        dropoffAddress: j.booking.dropoffAddress,
        estimatedVolume: Number(j.booking.estimatedVolume),
        preferredTime: j.booking.preferredTime.toISOString(),
        status: j.booking.status,
        createdAt: j.booking.createdAt.toISOString(),
        updatedAt: j.booking.updatedAt.toISOString(),
        customer: {
          id: j.booking.customer.id,
          phone: j.booking.customer.phone,
          displayName: j.booking.customer.displayName,
          createdAt: j.booking.customer.createdAt.toISOString(),
          updatedAt: j.booking.customer.updatedAt.toISOString(),
        },
      },
      assignedStaff: {
        id: j.assignedStaff.id,
        phone: j.assignedStaff.phone,
        displayName: j.assignedStaff.displayName,
        status: j.assignedStaff.status,
        createdAt: j.assignedStaff.createdAt.toISOString(),
        updatedAt: j.assignedStaff.updatedAt.toISOString(),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items: j.items.map((i: any) => ({
        id: i.id,
        jobId: i.jobId,
        name: i.name,
        quantity: i.quantity,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inspections: i.inspections.map((insp: any) => ({
          id: insp.id,
          itemId: insp.itemId,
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
      evidences: j.evidences.map((e: any) => ({
        id: e.id,
        jobId: e.jobId,
        itemId: e.itemId,
        type: e.type,
        storageKey: e.storageKey,
        mimeType: e.mimeType,
        fileSize: Number(e.fileSize),
        capturedAt: e.capturedAt.toISOString(),
        latitude: e.latitude ? Number(e.latitude) : null,
        longitude: e.longitude ? Number(e.longitude) : null,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
    };

    res.json({ success: true, data: mapped });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'FETCH_JOB_FAILED', message: (error as Error).message },
    });
  }
});

// POST /api/jobs/:id/check-in
jobRouter.post('/:id/check-in', async (req: Request, res: Response<ApiResponse<{ checkedInAt: string; version: number }>>) => {
  const { id } = req.params;
  const { pickupCheckinAt, expectedVersion } = req.body;

  try {
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: `Job ${id} not found` },
      });
      return;
    }

    // Invariant: State machine check
    const transitionCheck = canTransitionJob(job.status as JobStatus, JobStatus.IN_PROGRESS);
    if (!transitionCheck.allowed) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_TRANSITION', message: transitionCheck.reason || 'Invalid transition' },
      });
      return;
    }

    // Invariant: OCC Version check
    if (expectedVersion !== undefined && Number(expectedVersion) !== job.version) {
      res.status(409).json({
        success: false,
        error: {
          code: 'OCC_CONFLICT',
          message: `OCC Conflict: Expected version ${expectedVersion} does not match current version ${job.version}`,
        },
      });
      return;
    }

    const checkinTime = pickupCheckinAt ? new Date(pickupCheckinAt) : new Date();
    const updated = await prisma.job.update({
      where: { id },
      data: {
        pickupCheckinAt: checkinTime,
        status: JobStatus.IN_PROGRESS,
        version: { increment: 1 },
      },
    });

    res.json({
      success: true,
      data: { checkedInAt: checkinTime.toISOString(), version: updated.version },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'CHECKIN_FAILED', message: (error as Error).message },
    });
  }
});

// PATCH /api/jobs/:id/status
jobRouter.patch('/:id/status', async (req: Request, res: Response<ApiResponse<{ status: JobStatus; version: number }>>) => {
  const { id } = req.params;
  const { status: targetStatus, expectedVersion, abandonedReason } = req.body;

  if (!targetStatus) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Target status is required' },
    });
    return;
  }

  try {
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: `Job ${id} not found` },
      });
      return;
    }

    // Invariant: State machine transition check
    const transitionCheck = canTransitionJob(job.status as JobStatus, targetStatus as JobStatus, {
      abandonedReason,
    });
    if (!transitionCheck.allowed) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_TRANSITION', message: transitionCheck.reason || 'Invalid transition' },
      });
      return;
    }

    // Invariant: OCC Version check
    if (expectedVersion !== undefined && Number(expectedVersion) !== job.version) {
      res.status(409).json({
        success: false,
        error: {
          code: 'OCC_CONFLICT',
          message: `OCC Conflict: Expected version ${expectedVersion} does not match current version ${job.version}`,
        },
      });
      return;
    }

    const updated = await prisma.job.update({
      where: { id },
      data: {
        status: targetStatus as JobStatus,
        version: { increment: 1 },
        ...(targetStatus === JobStatus.ABANDONED ? { abandonedReason: abandonedReason.trim() } : {}),
      },
    });

    res.json({
      success: true,
      data: { status: updated.status as JobStatus, version: updated.version },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'STATUS_UPDATE_FAILED', message: (error as Error).message },
    });
  }
});

// PATCH /api/jobs/:id/assign
jobRouter.patch('/:id/assign', async (req: Request, res: Response<ApiResponse<{ assignedStaffId: string; version: number }>>) => {
  const { id } = req.params;
  const { staffId, expectedVersion } = req.body;

  if (!staffId) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'staffId is required' },
    });
    return;
  }

  try {
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: `Job ${id} not found` },
      });
      return;
    }

    const staff = await prisma.staff.findUnique({ where: { id: staffId } });
    if (!staff) {
      res.status(404).json({
        success: false,
        error: { code: 'STAFF_NOT_FOUND', message: `Staff ${staffId} not found` },
      });
      return;
    }

    // Invariant: Assignment Invariant check
    const assignCheck = canAssignStaffToJob(staff.role as StaffRole);
    if (!assignCheck.allowed) {
      res.status(400).json({
        success: false,
        error: { code: 'ASSIGNMENT_ROLE_VIOLATION', message: assignCheck.reason || 'Assignment forbidden' },
      });
      return;
    }

    // Invariant: OCC Version check
    if (expectedVersion !== undefined && Number(expectedVersion) !== job.version) {
      res.status(409).json({
        success: false,
        error: {
          code: 'OCC_CONFLICT',
          message: `OCC Conflict: Expected version ${expectedVersion} does not match current version ${job.version}`,
        },
      });
      return;
    }

    const updated = await prisma.job.update({
      where: { id },
      data: {
        assignedStaffId: staff.id,
        version: { increment: 1 },
      },
    });

    res.json({
      success: true,
      data: { assignedStaffId: updated.assignedStaffId, version: updated.version },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'ASSIGN_STAFF_FAILED', message: (error as Error).message },
    });
  }
});

// POST /api/jobs/:id/items
jobRouter.post('/:id/items', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, quantity } = req.body;

  try {
    const item = await prisma.item.create({
      data: {
        jobId: id,
        name,
        quantity: quantity || 1,
      },
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'CREATE_ITEM_FAILED', message: (error as Error).message },
    });
  }
});

// POST /api/jobs/:id/inspections
jobRouter.post('/:id/inspections', async (req: Request, res: Response<ApiResponse<ItemInspectionModel>>) => {
  const { itemId, checkpoint, quantity, condition, note, inspectedAt } = req.body;

  try {
    const inspection = await prisma.itemInspection.upsert({
      where: {
        itemId_checkpoint: {
          itemId,
          checkpoint: checkpoint as InspectionCheckpoint,
        },
      },
      update: {
        quantity: quantity || 1,
        condition: condition as ItemCondition,
        note,
        inspectedAt: inspectedAt ? new Date(inspectedAt) : new Date(),
      },
      create: {
        itemId,
        checkpoint: checkpoint as InspectionCheckpoint,
        quantity: quantity || 1,
        condition: condition as ItemCondition,
        note,
        inspectedAt: inspectedAt ? new Date(inspectedAt) : new Date(),
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: inspection.id,
        itemId: inspection.itemId,
        checkpoint: inspection.checkpoint,
        quantity: inspection.quantity,
        condition: inspection.condition,
        note: inspection.note,
        inspectedAt: inspection.inspectedAt.toISOString(),
        createdAt: inspection.createdAt.toISOString(),
        updatedAt: inspection.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'CREATE_INSPECTION_FAILED', message: (error as Error).message },
    });
  }
});
