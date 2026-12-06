-- CreateEnum
CREATE TYPE "PricingSource" AS ENUM ('MAP_ESTIMATE', 'COORDINATOR_RECALCULATED', 'MANUAL_OVERRIDE', 'PENDING_MANUAL');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "approach_distance_km" DECIMAL(10,2),
ADD COLUMN     "dropoff_lat" DOUBLE PRECISION,
ADD COLUMN     "dropoff_lng" DOUBLE PRECISION,
ADD COLUMN     "estimated_price" INTEGER,
ADD COLUMN     "final_price" INTEGER,
ADD COLUMN     "pickup_lat" DOUBLE PRECISION,
ADD COLUMN     "pickup_lng" DOUBLE PRECISION,
ADD COLUMN     "pricing_note" TEXT,
ADD COLUMN     "pricing_source" "PricingSource" NOT NULL DEFAULT 'PENDING_MANUAL',
ADD COLUMN     "transit_distance_km" DECIMAL(10,2);
