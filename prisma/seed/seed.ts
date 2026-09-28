import { PrismaClient, StaffRole, StaffStatus, BookingStatus, JobStatus, InspectionCheckpoint, ItemCondition, EvidenceType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding development database for Student Moving Service...');

  // Clean existing data in reverse order of foreign keys
  await prisma.signature.deleteMany();
  await prisma.completionReceipt.deleteMany();
  await prisma.evidence.deleteMany();
  await prisma.itemInspection.deleteMany();
  await prisma.item.deleteMany();
  await prisma.job.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.staff.deleteMany();
  await prisma.customer.deleteMany();

  // 1. Create Customers
  const customer1 = await prisma.customer.create({
    data: {
      phone: '0901234567',
      displayName: 'Nguyen Van A (Sinh vien)',
    },
  });

  const customer2 = await prisma.customer.create({
    data: {
      phone: '0912345678',
      displayName: 'Tran Thi B (Sinh vien)',
    },
  });

  // 2. Create Staff (Field Staff & Coordinator)
  const staff1 = await prisma.staff.create({
    data: {
      phone: '0988000111',
      displayName: 'Le Van Cuong (Field Staff)',
      role: StaffRole.STAFF,
      status: StaffStatus.ACTIVE,
    },
  });

  const staff2 = await prisma.staff.create({
    data: {
      phone: '0988000222',
      displayName: 'Pham Quoc Dat (Field Staff)',
      role: StaffRole.STAFF,
      status: StaffStatus.ACTIVE,
    },
  });

  const coordinator = await prisma.staff.create({
    data: {
      phone: '0988000999',
      displayName: 'Tran Van Dieu Phoi (Coordinator)',
      role: StaffRole.COORDINATOR,
      status: StaffStatus.ACTIVE,
    },
  });

  // 3. Create Bookings
  const booking1 = await prisma.booking.create({
    data: {
      customerId: customer1.id,
      pickupAddress: 'KTX Khu A, DHQG TP.HCM, Linh Trung, Thu Duc',
      dropoffAddress: '123 Vo Van Ngan, Linh Chieu, Thu Duc',
      estimatedVolume: 4.5,
      preferredTime: new Date(Date.now() + 24 * 3600 * 1000),
      status: BookingStatus.CONVERTED,
    },
  });

  const booking2 = await prisma.booking.create({
    data: {
      customerId: customer2.id,
      pickupAddress: 'KTX Khu B, DHQG TP.HCM, Di An, Binh Duong',
      dropoffAddress: '45/2 Duong so 8, Tang Nhon Phu B, Q9',
      estimatedVolume: 3.0,
      preferredTime: new Date(Date.now() + 48 * 3600 * 1000),
      status: BookingStatus.CONVERTED,
    },
  });

  // 4. Create Jobs
  const job1 = await prisma.job.create({
    data: {
      bookingId: booking1.id,
      assignedStaffId: staff1.id,
      scheduledAt: booking1.preferredTime,
      status: JobStatus.IN_PROGRESS,
      pickupCheckinAt: new Date(),
    },
  });

  const job2 = await prisma.job.create({
    data: {
      bookingId: booking2.id,
      assignedStaffId: staff2.id,
      scheduledAt: booking2.preferredTime,
      status: JobStatus.ASSIGNED,
    },
  });

  // 5. Create Items for Job 1
  const item1 = await prisma.item.create({
    data: {
      jobId: job1.id,
      name: 'Tu lanh mini Aqua 90L',
      quantity: 1,
    },
  });

  const item2 = await prisma.item.create({
    data: {
      jobId: job1.id,
      name: 'Thung sach vo & tai lieu hoc tap',
      quantity: 3,
    },
  });

  const item3 = await prisma.item.create({
    data: {
      jobId: job1.id,
      name: 'Ban hoc gap go cao su',
      quantity: 1,
    },
  });

  // 6. Create Item Inspections for Job 1 (Pickup)
  await prisma.itemInspection.create({
    data: {
      itemId: item1.id,
      checkpoint: InspectionCheckpoint.PICKUP,
      quantity: 1,
      condition: ItemCondition.GOOD,
      note: 'Hoat dong binh thuong, khong mop meo',
    },
  });

  await prisma.itemInspection.create({
    data: {
      itemId: item2.id,
      checkpoint: InspectionCheckpoint.PICKUP,
      quantity: 3,
      condition: ItemCondition.GOOD,
      note: 'Dong goi ky trong thung carton',
    },
  });

  await prisma.itemInspection.create({
    data: {
      itemId: item3.id,
      checkpoint: InspectionCheckpoint.PICKUP,
      quantity: 1,
      condition: ItemCondition.MINOR_DAMAGE,
      note: 'Mat ban co vet tray xuoc nhe o goc phai',
    },
  });

  // 7. Create Evidence for Job 1
  await prisma.evidence.create({
    data: {
      jobId: job1.id,
      itemId: item3.id,
      type: EvidenceType.PICKUP,
      storageKey: 'evidences/sample-table-scratch.jpg',
      mimeType: 'image/jpeg',
      fileSize: BigInt(245800),
      latitude: 10.870012,
      longitude: 106.803054,
    },
  });

  console.log('Seeding completed successfully!');
  console.log(`- Customers: ${customer1.displayName}, ${customer2.displayName}`);
  console.log(`- Staff: ${staff1.displayName}, ${staff2.displayName}`);
  console.log(`- Coordinator: ${coordinator.displayName}`);
  console.log(`- Jobs created: ${job1.id} (version: ${job1.version}), ${job2.id} (version: ${job2.version})`);
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
