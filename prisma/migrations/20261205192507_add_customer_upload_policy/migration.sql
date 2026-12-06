-- CreateEnum
CREATE TYPE "ChatMediaStatus" AS ENUM ('PENDING', 'ATTACHED', 'PURGED');

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "attachment_purged_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "upload_blocked_until" TIMESTAMPTZ,
ADD COLUMN     "upload_strike_window_start" TIMESTAMPTZ,
ADD COLUMN     "upload_strikes" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "chat_media_assets" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "storage_key" VARCHAR(512) NOT NULL,
    "thumbnail_key" VARCHAR(512) NOT NULL,
    "total_bytes" INTEGER NOT NULL,
    "status" "ChatMediaStatus" NOT NULL DEFAULT 'PENDING',
    "message_id" UUID,
    "expires_at" TIMESTAMPTZ,
    "purged_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_media_assets_storage_key_key" ON "chat_media_assets"("storage_key");

-- CreateIndex
CREATE INDEX "chat_media_assets_customer_id_status_created_at_idx" ON "chat_media_assets"("customer_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "chat_media_assets_status_expires_at_idx" ON "chat_media_assets"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "chat_media_assets" ADD CONSTRAINT "chat_media_assets_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
