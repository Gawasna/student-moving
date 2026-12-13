-- CreateEnum
CREATE TYPE "JobIncidentStatus" AS ENUM ('OPEN', 'RESOLVED_REASSIGNED', 'RESOLVED_ABANDONED');

-- AlterTable
ALTER TABLE "staff" ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "job_incidents" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "reported_by_staff_id" UUID NOT NULL,
    "reason" VARCHAR(255) NOT NULL,
    "note" TEXT,
    "status" "JobIncidentStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by_coordinator_id" UUID,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "job_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_incidents_job_id_status_idx" ON "job_incidents"("job_id", "status");

-- CreateIndex
CREATE INDEX "job_incidents_reported_by_staff_id_idx" ON "job_incidents"("reported_by_staff_id");

-- AddForeignKey
ALTER TABLE "job_incidents" ADD CONSTRAINT "job_incidents_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_incidents" ADD CONSTRAINT "job_incidents_reported_by_staff_id_fkey" FOREIGN KEY ("reported_by_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_incidents" ADD CONSTRAINT "job_incidents_resolved_by_coordinator_id_fkey" FOREIGN KEY ("resolved_by_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
