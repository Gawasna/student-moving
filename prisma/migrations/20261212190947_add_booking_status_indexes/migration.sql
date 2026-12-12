-- CreateIndex
CREATE INDEX "bookings_status_created_at_idx" ON "bookings"("status", "created_at");

-- CreateIndex
CREATE INDEX "bookings_assigned_coordinator_id_status_idx" ON "bookings"("assigned_coordinator_id", "status");
