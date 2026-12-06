-- AlterTable
ALTER TABLE "room_memberships" ADD COLUMN     "last_read_at" TIMESTAMPTZ,
ADD COLUMN     "last_read_message_id" UUID;
