-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "assigned_coordinator_id" UUID;

-- CreateTable
CREATE TABLE "job_assignments" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_assignments_staff_id_idx" ON "job_assignments"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_assignments_job_id_staff_id_key" ON "job_assignments"("job_id", "staff_id");

-- CreateIndex
CREATE INDEX "bookings_assigned_coordinator_id_idx" ON "bookings"("assigned_coordinator_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_assigned_coordinator_id_fkey" FOREIGN KEY ("assigned_coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignments" ADD CONSTRAINT "job_assignments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignments" ADD CONSTRAINT "job_assignments_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill existing jobs into job_assignments
INSERT INTO "job_assignments" ("id", "job_id", "staff_id", "assigned_at")
SELECT gen_random_uuid(), j."id", j."assigned_staff_id", j."created_at"
FROM "jobs" j
ON CONFLICT ("job_id", "staff_id") DO NOTHING;

-- Backfill bookings.assigned_coordinator_id from created_by_coordinator_id or active chat assignment
UPDATE "bookings" b
SET "assigned_coordinator_id" = COALESCE(
    b."created_by_coordinator_id",
    (
        SELECT ca."coordinator_id"
        FROM "chat_rooms" cr
        JOIN "coordinator_assignments" ca ON ca."room_id" = cr."id"
        WHERE cr."customer_id" = b."customer_id"
          AND cr."room_type" = 'CUSTOMER_SUPPORT'
          AND ca."status" = 'ACTIVE'
          AND ca."coordinator_id" IS NOT NULL
        ORDER BY ca."claimed_at" DESC NULLS LAST, ca."created_at" DESC
        LIMIT 1
    )
)
WHERE b."assigned_coordinator_id" IS NULL;
