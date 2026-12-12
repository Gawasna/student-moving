-- AlterTable
ALTER TABLE "evidences" ADD COLUMN     "captured_by_staff_id" UUID;

-- AlterTable
ALTER TABLE "item_inspections" ADD COLUMN     "inspected_by_staff_id" UUID;

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "created_by_staff_id" UUID;

-- CreateIndex
CREATE INDEX "evidences_captured_by_staff_id_idx" ON "evidences"("captured_by_staff_id");

-- CreateIndex
CREATE INDEX "item_inspections_inspected_by_staff_id_idx" ON "item_inspections"("inspected_by_staff_id");

-- CreateIndex
CREATE INDEX "items_created_by_staff_id_idx" ON "items"("created_by_staff_id");

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_staff_id_fkey" FOREIGN KEY ("created_by_staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_inspections" ADD CONSTRAINT "item_inspections_inspected_by_staff_id_fkey" FOREIGN KEY ("inspected_by_staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_captured_by_staff_id_fkey" FOREIGN KEY ("captured_by_staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
