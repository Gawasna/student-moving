import fs from 'node:fs';
import path from 'node:path';
import {
  PrismaClient,
  StaffRole,
  StaffStatus,
  BookingStatus,
  JobStatus,
  InspectionCheckpoint,
  ItemCondition,
  EvidenceType,
} from '@prisma/client';
import { hashPassword } from '@student-moving/shared';

const prisma = new PrismaClient();

// Minimal valid 1x1 JPEG bytes for seeded sample evidence when HTTP storage is active
const SAMPLE_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function parseOptions() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run') || process.env.npm_config_dry_run === 'true';
  const reset =
    args.has('--reset') ||
    process.env.SEED_RESET === 'true' ||
    process.env.npm_config_reset === 'true';
  return { dryRun, reset };
}

function maskDatabaseUrl(rawUrl) {
  if (!rawUrl) return '(unset)';
  return rawUrl.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@');
}

function loadRootEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

async function ensureSampleStorageArtifact(storageKey) {
  const driver = process.env.STORAGE_DRIVER || 'filesystem';
  const endpoint = (process.env.STORAGE_ENDPOINT || '').replace(/\/+$/, '');
  if (driver !== 'http' || !endpoint) return;

  const url = `${endpoint}/${storageKey.replace(/^\/+/, '')}`;
  try {
    const headOrGet = await fetch(url, { method: 'GET' });
    if (headOrGet.ok) return;

    const bytes = Buffer.from(SAMPLE_JPEG_BASE64, 'base64');
    const putRes = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: bytes,
    });
    if (putRes.ok) {
      console.log(`[seed] Uploaded placeholder artifact to ${url}`);
    } else {
      console.warn(`[seed] Could not upload placeholder artifact (${putRes.status}) at ${url}`);
    }
  } catch (err) {
    console.warn(`[seed] Storage endpoint unreachable (${endpoint}): ${(err as Error).message}`);
  }
}

async function main() {
  loadRootEnvIfNeeded();
  const { dryRun, reset } = parseOptions();

  const counts = {
    customers: await prisma.customer.count(),
    staff: await prisma.staff.count(),
    bookings: await prisma.booking.count(),
    jobs: await prisma.job.count(),
    evidences: await prisma.evidence.count(),
  };

  console.log(`[seed] Target DB: ${maskDatabaseUrl(process.env.DATABASE_URL)}`);
  console.log(`[seed] Mode: ${reset ? 'RESET (destructive wipe)' : 'SAFE_UPSERT (non-destructive)'}${dryRun ? ' [DRY-RUN]' : ''}`);
  console.log('[seed] Current row counts:', counts);

  if (dryRun) {
    console.log('[seed] Dry-run complete. No database or storage writes were performed.');
    return;
  }

  if (reset) {
    console.log('[seed] Resetting all tables before seeding...');
    await prisma.signature.deleteMany();
    await prisma.completionReceipt.deleteMany();
    await prisma.evidence.deleteMany();
    await prisma.itemInspection.deleteMany();
    await prisma.item.deleteMany();
    await prisma.job.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.staff.deleteMany();
    await prisma.customer.deleteMany();
  }

  // 1. Ensure baseline Customers
  const customer1 = await prisma.customer.upsert({
    where: { phone: '0901234567' },
    update: {},
    create: {
      phone: '0901234567',
      displayName: 'Nguyen Van A (Sinh vien)',
    },
  });

  const customer2 = await prisma.customer.upsert({
    where: { phone: '0912345678' },
    update: {},
    create: {
      phone: '0912345678',
      displayName: 'Tran Thi B (Sinh vien)',
    },
  });

  // 2. Ensure baseline Staff (Field Staff & Coordinator)
  const defaultStaffPassword = process.env.SEED_STAFF_PASSWORD || 'Staff@2026';
  const defaultStaffPasswordHash = await hashPassword(defaultStaffPassword);

  const staff1 = await prisma.staff.upsert({
    where: { phone: '0988000111' },
    update: {},
    create: {
      phone: '0988000111',
      displayName: 'Le Van Cuong (Field Staff)',
      passwordHash: defaultStaffPasswordHash,
      role: StaffRole.STAFF,
      status: StaffStatus.ACTIVE,
    },
  });

  const staff2 = await prisma.staff.upsert({
    where: { phone: '0988000222' },
    update: {},
    create: {
      phone: '0988000222',
      displayName: 'Pham Quoc Dat (Field Staff)',
      passwordHash: defaultStaffPasswordHash,
      role: StaffRole.STAFF,
      status: StaffStatus.ACTIVE,
    },
  });

  const staff3 = await prisma.staff.upsert({
    where: { phone: '0988000333' },
    update: {},
    create: {
      phone: '0988000333',
      displayName: 'Hoang Gia Bao (Field Staff)',
      passwordHash: defaultStaffPasswordHash,
      role: StaffRole.STAFF,
      status: StaffStatus.ACTIVE,
    },
  });

  const coordinator = await prisma.staff.upsert({
    where: { phone: '0988000999' },
    update: {},
    create: {
      phone: '0988000999',
      displayName: 'Tran Van Dieu Phoi (Coordinator)',
      passwordHash: defaultStaffPasswordHash,
      role: StaffRole.COORDINATOR,
      status: StaffStatus.ACTIVE,
    },
  });

  const coordinator2 = await prisma.staff.upsert({
    where: { phone: '0988000888' },
    update: {},
    create: {
      phone: '0988000888',
      displayName: 'Nguyen Minh Quan (Coordinator)',
      passwordHash: defaultStaffPasswordHash,
      role: StaffRole.COORDINATOR,
      status: StaffStatus.ACTIVE,
    },
  });

  // Backfill legacy staff accounts that do not have a passwordHash yet
  await prisma.staff.updateMany({
    where: { passwordHash: null },
    data: { passwordHash: defaultStaffPasswordHash },
  });

  // 3. Seed sample Bookings/Jobs/Items/Evidence only if no jobs exist yet (safe mode)
  const existingJobs = await prisma.job.count();
  if (existingJobs === 0) {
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

    const item1 = await prisma.item.create({
      data: { jobId: job1.id, name: 'Tu lanh mini Aqua 90L', quantity: 1 },
    });
    const item2 = await prisma.item.create({
      data: { jobId: job1.id, name: 'Thung sach vo & tai lieu hoc tap', quantity: 3 },
    });
    const item3 = await prisma.item.create({
      data: { jobId: job1.id, name: 'Ban hoc gap go cao su', quantity: 1 },
    });

    await prisma.itemInspection.createMany({
      data: [
        {
          itemId: item1.id,
          checkpoint: InspectionCheckpoint.PICKUP,
          quantity: 1,
          condition: ItemCondition.GOOD,
          note: 'Hoat dong binh thuong, khong mop meo',
        },
        {
          itemId: item2.id,
          checkpoint: InspectionCheckpoint.PICKUP,
          quantity: 3,
          condition: ItemCondition.GOOD,
          note: 'Dong goi ky trong thung carton',
        },
        {
          itemId: item3.id,
          checkpoint: InspectionCheckpoint.PICKUP,
          quantity: 1,
          condition: ItemCondition.MINOR_DAMAGE,
          note: 'Mat ban co vet tray xuoc nhe o goc phai',
        },
      ],
    });

    const sampleKey = 'evidences/sample-table-scratch.jpg';
    await prisma.evidence.create({
      data: {
        jobId: job1.id,
        itemId: item3.id,
        type: EvidenceType.PICKUP,
        storageKey: sampleKey,
        mimeType: 'image/jpeg',
        fileSize: BigInt(Buffer.from(SAMPLE_JPEG_BASE64, 'base64').length),
        latitude: 10.870012,
        longitude: 106.803054,
      },
    });
    await ensureSampleStorageArtifact(sampleKey);
    console.log(`[seed] Created initial jobs: ${job1.id}, ${job2.id}`);
  } else {
    console.log(`[seed] Preserved ${existingJobs} existing job(s) (use 'npm run db:seed:reset' to wipe & reseed).`);
    await ensureSampleStorageArtifact('evidences/sample-table-scratch.jpg');
  }

  console.log('[seed] Completed successfully!');
  console.log(`- Baseline customers: ${customer1.phone}, ${customer2.phone}`);
  console.log(`- Baseline staff: ${staff1.phone}, ${staff2.phone}, ${staff3.phone}, coordinator: ${coordinator.phone}`);
}

main()
  .catch((e) => {
    console.error('[seed] Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
