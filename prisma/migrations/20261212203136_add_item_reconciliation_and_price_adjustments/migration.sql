-- CreateEnum
CREATE TYPE "ItemSource" AS ENUM ('BOOKING', 'STAFF_ADDED');

-- CreateEnum
CREATE TYPE "ItemReconciliationStatus" AS ENUM ('MATCHED', 'MISSING', 'EXTRA', 'ADJUSTED');

-- CreateEnum
CREATE TYPE "PriceAdjustmentStatus" AS ENUM ('DRAFT', 'PENDING_CUSTOMER', 'PENDING_COORDINATOR', 'APPROVED', 'DISPUTED', 'REJECTED');

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "bulky_item_type" VARCHAR(64),
ADD COLUMN     "declared_quantity" INTEGER,
ADD COLUMN     "reconciliation_status" "ItemReconciliationStatus" NOT NULL DEFAULT 'EXTRA',
ADD COLUMN     "source" "ItemSource" NOT NULL DEFAULT 'STAFF_ADDED',
ADD COLUMN     "weight_kg" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "price_adjustments" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "source_item_id" UUID,
    "category" VARCHAR(32) NOT NULL,
    "amount_vnd" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "is_auto_suggested" BOOLEAN NOT NULL DEFAULT false,
    "reported_by" VARCHAR(32) NOT NULL,
    "created_by_staff_id" UUID,
    "status" "PriceAdjustmentStatus" NOT NULL DEFAULT 'DRAFT',
    "customer_confirmed_at" TIMESTAMPTZ,
    "customer_confirmation_method" VARCHAR(32),
    "customer_note" TEXT,
    "resolved_by_coordinator_id" UUID,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "price_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "price_adjustments_job_id_idx" ON "price_adjustments"("job_id");

-- CreateIndex
CREATE INDEX "price_adjustments_booking_id_idx" ON "price_adjustments"("booking_id");

-- CreateIndex
CREATE INDEX "price_adjustments_status_idx" ON "price_adjustments"("status");

-- AddForeignKey
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_source_item_id_fkey" FOREIGN KEY ("source_item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_created_by_staff_id_fkey" FOREIGN KEY ("created_by_staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_resolved_by_coordinator_id_fkey" FOREIGN KEY ("resolved_by_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
