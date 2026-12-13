-- CreateEnum
CREATE TYPE "EvidenceReviewStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "evidences" ADD COLUMN     "review_note" TEXT,
ADD COLUMN     "review_status" "EvidenceReviewStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "reviewed_at" TIMESTAMPTZ,
ADD COLUMN     "reviewed_by_coordinator_id" UUID;

-- CreateIndex
CREATE INDEX "evidences_job_id_review_status_idx" ON "evidences"("job_id", "review_status");

-- CreateIndex
CREATE INDEX "evidences_reviewed_by_coordinator_id_idx" ON "evidences"("reviewed_by_coordinator_id");

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_reviewed_by_coordinator_id_fkey" FOREIGN KEY ("reviewed_by_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
