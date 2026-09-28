import { Router, Request, Response } from 'express';
import { ApiResponse, BookingModel } from '@student-moving/shared';
import { prisma } from '../db/prisma';

export const bookingRouter = Router();

// GET /api/bookings
bookingRouter.get('/', async (req: Request, res: Response<ApiResponse<BookingModel[]>>) => {
  const customerId = req.query.customerId as string;

  try {
    const bookings = await prisma.booking.findMany({
      where: customerId ? { customerId } : undefined,
      include: { customer: true },
      orderBy: { createdAt: 'desc' },
    });

    const mapped: BookingModel[] = bookings.map((b) => ({
      id: b.id,
      customerId: b.customerId,
      pickupAddress: b.pickupAddress,
      dropoffAddress: b.dropoffAddress,
      estimatedVolume: Number(b.estimatedVolume),
      preferredTime: b.preferredTime.toISOString(),
      status: b.status,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
      customer: {
        id: b.customer.id,
        phone: b.customer.phone,
        displayName: b.customer.displayName,
        createdAt: b.customer.createdAt.toISOString(),
        updatedAt: b.customer.updatedAt.toISOString(),
      },
    }));

    res.json({ success: true, data: mapped });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'FETCH_BOOKINGS_FAILED', message: (error as Error).message },
    });
  }
});

// POST /api/bookings
bookingRouter.post('/', async (req: Request, res: Response<ApiResponse<BookingModel>>) => {
  const { customerId, pickupAddress, dropoffAddress, estimatedVolume, preferredTime } = req.body;

  if (!customerId || !pickupAddress || !dropoffAddress) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Missing required booking fields' },
    });
    return;
  }

  try {
    const booking = await prisma.booking.create({
      data: {
        customerId,
        pickupAddress,
        dropoffAddress,
        estimatedVolume: estimatedVolume || 1.0,
        preferredTime: preferredTime ? new Date(preferredTime) : new Date(),
      },
      include: { customer: true },
    });

    res.status(201).json({
      success: true,
      data: {
        id: booking.id,
        customerId: booking.customerId,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        estimatedVolume: Number(booking.estimatedVolume),
        preferredTime: booking.preferredTime.toISOString(),
        status: booking.status,
        createdAt: booking.createdAt.toISOString(),
        updatedAt: booking.updatedAt.toISOString(),
        customer: {
          id: booking.customer.id,
          phone: booking.customer.phone,
          displayName: booking.customer.displayName,
          createdAt: booking.customer.createdAt.toISOString(),
          updatedAt: booking.customer.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'CREATE_BOOKING_FAILED', message: (error as Error).message },
    });
  }
});
