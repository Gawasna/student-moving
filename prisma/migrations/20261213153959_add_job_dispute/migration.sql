-- CreateEnum
CREATE TYPE "DisputeCategory" AS ENUM ('DAMAGED_ITEM', 'MISSING_ITEM', 'PRICING_DISPUTE', 'SERVICE_QUALITY', 'OTHER');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED_COMPENSATED', 'RESOLVED_NO_COMPENSATION', 'REJECTED');

-- AlterEnum
ALTER TYPE "JobStatus" ADD VALUE 'DISPUTED';

-- CreateTable
CREATE TABLE "job_disputes" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "reported_by_customer_id" UUID NOT NULL,
    "stage_at_report" "JobStatus" NOT NULL DEFAULT 'COMPLETED',
    "category" "DisputeCategory" NOT NULL,
    "item_id" UUID,
    "evidence_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "claimed_amount" INTEGER NOT NULL DEFAULT 0,
    "approved_compensation_amount" INTEGER,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_note" TEXT,
    "resolved_by_coordinator_id" UUID,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "job_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_disputes_job_id_status_idx" ON "job_disputes"("job_id", "status");

-- CreateIndex
CREATE INDEX "job_disputes_reported_by_customer_id_idx" ON "job_disputes"("reported_by_customer_id");

-- AddForeignKey
ALTER TABLE "job_disputes" ADD CONSTRAINT "job_disputes_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_disputes" ADD CONSTRAINT "job_disputes_reported_by_customer_id_fkey" FOREIGN KEY ("reported_by_customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_disputes" ADD CONSTRAINT "job_disputes_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_disputes" ADD CONSTRAINT "job_disputes_resolved_by_coordinator_id_fkey" FOREIGN KEY ("resolved_by_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
