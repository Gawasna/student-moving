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
  const {
    customerId: inputCustomerId,
    phone,
    pickupAddress,
    dropoffAddress,
    estimatedVolume,
    preferredTime,
    customerNote,
  } = req.body;

  const details: Array<{ field: string; message: string }> = [];

  // Validate pickupAddress
  if (!pickupAddress || typeof pickupAddress !== 'string' || !pickupAddress.trim()) {
    details.push({ field: 'pickupAddress', message: 'Pickup address is required' });
  }

  // Validate dropoffAddress
  if (!dropoffAddress || typeof dropoffAddress !== 'string' || !dropoffAddress.trim()) {
    details.push({ field: 'dropoffAddress', message: 'Dropoff address is required' });
  }

  // Validate estimatedVolume
  const volumeNum = Number(estimatedVolume);
  if (isNaN(volumeNum) || volumeNum <= 0) {
    details.push({ field: 'estimatedVolume', message: 'Estimated volume must be greater than 0' });
  } else if (volumeNum > 50) {
    details.push({ field: 'estimatedVolume', message: 'Estimated volume cannot exceed 50 m³' });
  }

  // Validate preferredTime
  if (!preferredTime) {
    details.push({ field: 'preferredTime', message: 'Preferred time is required' });
  } else {
    const prefDate = new Date(preferredTime);
    if (isNaN(prefDate.getTime())) {
      details.push({ field: 'preferredTime', message: 'Preferred time must be a valid ISO 8601 date string' });
    } else {
      const now = Date.now();
      // Minimum lead time: 2 hours in advance (allowing 2 minutes grace for network/clock skew)
      const minAllowed = now + (2 * 60 * 60 * 1000) - (2 * 60 * 1000);
      if (prefDate.getTime() < minAllowed) {
        details.push({
          field: 'preferredTime',
          message: 'Preferred time must be at least 2 hours in advance',
        });
      }
    }
  }

  // Validate Customer / Phone identification
  if (!inputCustomerId && (!phone || typeof phone !== 'string' || !phone.trim())) {
    details.push({
      field: 'phone',
      message: 'Either customerId or valid phone number is required for booking',
    });
  } else if (phone && !/^[0-9+]{9,15}$/.test(phone.trim())) {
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
    let resolvedCustomerId = inputCustomerId;

    // Resolve or upsert customer if using phone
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
        resolvedCustomerId = createdCustomer.id;
      }
    } else if (resolvedCustomerId) {
      // Ensure provided customerId actually exists
      const existing = await prisma.customer.findUnique({
        where: { id: resolvedCustomerId },
      });
      if (!existing) {
        // Fallback: if provided phone exists, connect to it, else create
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

    // Standardize note into pickupAddress if note is supplied and not already in address
    let finalPickupAddress = pickupAddress.trim();
    if (customerNote && typeof customerNote === 'string' && customerNote.trim()) {
      const trimmedNote = customerNote.trim();
      if (!finalPickupAddress.includes(trimmedNote)) {
        finalPickupAddress = `${finalPickupAddress} [Ghi chú: ${trimmedNote}]`;
      }
    }

    const booking = await prisma.booking.create({
      data: {
        customerId: resolvedCustomerId,
        pickupAddress: finalPickupAddress,
        dropoffAddress: dropoffAddress.trim(),
        estimatedVolume: volumeNum,
        preferredTime: new Date(preferredTime),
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
