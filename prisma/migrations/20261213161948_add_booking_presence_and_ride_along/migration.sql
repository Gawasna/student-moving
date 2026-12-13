-- CreateEnum
CREATE TYPE "EndpointPresence" AS ENUM ('CUSTOMER', 'REPRESENTATIVE', 'UNATTENDED');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "dropoff_contact" JSONB,
ADD COLUMN     "dropoff_presence" "EndpointPresence" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "pickup_contact" JSONB,
ADD COLUMN     "pickup_presence" "EndpointPresence" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "ride_along" BOOLEAN NOT NULL DEFAULT false;
