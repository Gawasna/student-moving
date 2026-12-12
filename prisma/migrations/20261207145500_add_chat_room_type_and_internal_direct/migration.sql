-- CreateEnum
CREATE TYPE "ChatRoomType" AS ENUM ('CUSTOMER_SUPPORT', 'INTERNAL_DIRECT');

-- AlterTable
ALTER TABLE "chat_rooms" ADD COLUMN     "direct_key" VARCHAR(128),
ADD COLUMN     "room_type" "ChatRoomType" NOT NULL DEFAULT 'CUSTOMER_SUPPORT',
ALTER COLUMN "customer_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "chat_rooms_direct_key_key" ON "chat_rooms"("direct_key");

-- CreateIndex
CREATE INDEX "chat_rooms_room_type_updated_at_idx" ON "chat_rooms"("room_type", "updated_at");
