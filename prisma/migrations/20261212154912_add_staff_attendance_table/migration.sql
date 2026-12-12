-- AlterTable
ALTER TABLE "staff" ADD COLUMN     "duty_status" "StaffDutyStatus" NOT NULL DEFAULT 'OFF_DUTY',
ADD COLUMN     "last_checkin_at" TIMESTAMPTZ,
ADD COLUMN     "last_checkout_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "staff_attendance_logs" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "duty_status" "StaffDutyStatus" NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_attendance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staff_attendance_logs_staff_id_created_at_idx" ON "staff_attendance_logs"("staff_id", "created_at");

-- AddForeignKey
ALTER TABLE "staff_attendance_logs" ADD CONSTRAINT "staff_attendance_logs_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
