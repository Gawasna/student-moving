-- CreateEnum
CREATE TYPE "DelayStatus" AS ENUM ('ON_TIME', 'AT_RISK', 'DELAYED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'JOB_AT_RISK';
ALTER TYPE "NotificationType" ADD VALUE 'JOB_DELAYED';
ALTER TYPE "NotificationType" ADD VALUE 'JOB_DELAY_REPORTED';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "estimated_duration_minutes" INTEGER;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "actual_arrival_at" TIMESTAMPTZ,
ADD COLUMN     "coordinator_notified_customer_at" TIMESTAMPTZ,
ADD COLUMN     "customer_delay_reported_at" TIMESTAMPTZ,
ADD COLUMN     "delay_detected_at" TIMESTAMPTZ,
ADD COLUMN     "delay_status" "DelayStatus" NOT NULL DEFAULT 'ON_TIME',
ADD COLUMN     "estimated_delay_minutes" INTEGER,
ADD COLUMN     "estimated_duration_minutes" INTEGER,
ADD COLUMN     "eta_at" TIMESTAMPTZ,
ADD COLUMN     "staff_delay_reason" TEXT,
ADD COLUMN     "staff_delay_reported_at" TIMESTAMPTZ;
