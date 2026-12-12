-- CreateEnum
CREATE TYPE "BookingCompleteness" AS ENUM ('INCOMPLETE', 'COMPLETE');

-- CreateEnum
CREATE TYPE "BookingActorRole" AS ENUM ('CUSTOMER', 'COORDINATOR');

-- CreateEnum
CREATE TYPE "VehicleTier" AS ENUM ('MINI_TRUCK_350', 'VAN_500', 'TRUCK_1000');

-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'PENDING_CUSTOMER_CONFIRM';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "bulky_items" JSONB,
ADD COLUMN     "completeness" "BookingCompleteness" NOT NULL DEFAULT 'INCOMPLETE',
ADD COLUMN     "contact_phone" VARCHAR(50),
ADD COLUMN     "coordinator_confirmed_at" TIMESTAMPTZ,
ADD COLUMN     "created_by_coordinator_id" UUID,
ADD COLUMN     "created_by_role" "BookingActorRole" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "customer_confirmed_at" TIMESTAMPTZ,
ADD COLUMN     "customer_note" TEXT,
ADD COLUMN     "dropoff_access" JSONB,
ADD COLUMN     "is_preliminary_quote" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "labor_helper_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_edited_at" TIMESTAMPTZ,
ADD COLUMN     "last_edited_by_role" "BookingActorRole" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "package_id" VARCHAR(64),
ADD COLUMN     "pickup_access" JSONB,
ADD COLUMN     "pricing_version" VARCHAR(32),
ADD COLUMN     "quote_breakdown" JSONB,
ADD COLUMN     "vehicle_tier" "VehicleTier";

-- CreateIndex
CREATE INDEX "bookings_created_by_coordinator_id_idx" ON "bookings"("created_by_coordinator_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_created_by_coordinator_id_fkey" FOREIGN KEY ("created_by_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
