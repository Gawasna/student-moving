-- CreateEnum
CREATE TYPE "ChatRoomStatus" AS ENUM ('OPEN', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CoordinatorAssignmentStatus" AS ENUM ('PENDING_CLAIM', 'ACTIVE', 'RELEASED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "RoomMemberType" AS ENUM ('CUSTOMER', 'COORDINATOR', 'STAFF');

-- CreateEnum
CREATE TYPE "RoomMembershipStatus" AS ENUM ('ACTIVE', 'LOCKED', 'REVOKED');

-- CreateEnum
CREATE TYPE "ChatSenderType" AS ENUM ('CUSTOMER', 'COORDINATOR', 'STAFF', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ChatMessageType" AS ENUM ('TEXT', 'CONTEXT_CARD', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ChatRefType" AS ENUM ('BOOKING', 'JOB');

-- CreateEnum
CREATE TYPE "NotificationRecipientType" AS ENUM ('CUSTOMER', 'STAFF');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('NEW_MESSAGE', 'ROOM_OFFER', 'ROOM_CLAIMED');

-- CreateEnum
CREATE TYPE "PushPlatform" AS ENUM ('WEB_PUSH', 'FCM_ANDROID');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "JobStatus" ADD VALUE 'CLIENT_CONFIRMED';
ALTER TYPE "JobStatus" ADD VALUE 'CLOSED';

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "completed_at" TIMESTAMPTZ,
ADD COLUMN     "reopened_at" TIMESTAMPTZ,
ADD COLUMN     "reopened_reason" TEXT;

-- CreateTable
CREATE TABLE "chat_rooms" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "status" "ChatRoomStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "chat_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coordinator_assignments" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "coordinator_id" UUID,
    "status" "CoordinatorAssignmentStatus" NOT NULL DEFAULT 'PENDING_CLAIM',
    "priority_score" INTEGER NOT NULL DEFAULT 0,
    "claimed_at" TIMESTAMPTZ,
    "released_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "coordinator_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_memberships" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "member_type" "RoomMemberType" NOT NULL,
    "member_id" UUID NOT NULL,
    "job_id" UUID,
    "status" "RoomMembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "access_from_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "access_from_message_id" UUID,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "room_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "sender_type" "ChatSenderType" NOT NULL,
    "sender_id" UUID,
    "message_type" "ChatMessageType" NOT NULL DEFAULT 'TEXT',
    "content" TEXT NOT NULL,
    "ref_type" "ChatRefType",
    "ref_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_type" "NotificationRecipientType" NOT NULL,
    "recipient_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_push_tokens" (
    "id" UUID NOT NULL,
    "owner_type" "NotificationRecipientType" NOT NULL,
    "owner_id" UUID NOT NULL,
    "platform" "PushPlatform" NOT NULL,
    "token_or_subscription" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_used_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "device_push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_rooms_customer_id_key" ON "chat_rooms"("customer_id");

-- CreateIndex
CREATE INDEX "coordinator_assignments_status_priority_score_idx" ON "coordinator_assignments"("status", "priority_score");

-- CreateIndex
CREATE INDEX "coordinator_assignments_room_id_status_idx" ON "coordinator_assignments"("room_id", "status");

-- CreateIndex
CREATE INDEX "coordinator_assignments_coordinator_id_status_idx" ON "coordinator_assignments"("coordinator_id", "status");

-- CreateIndex
CREATE INDEX "room_memberships_room_id_member_type_member_id_status_idx" ON "room_memberships"("room_id", "member_type", "member_id", "status");

-- CreateIndex
CREATE INDEX "room_memberships_job_id_status_idx" ON "room_memberships"("job_id", "status");

-- CreateIndex
CREATE INDEX "chat_messages_room_id_created_at_idx" ON "chat_messages"("room_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_recipient_type_recipient_id_is_read_idx" ON "notifications"("recipient_type", "recipient_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_recipient_type_recipient_id_created_at_idx" ON "notifications"("recipient_type", "recipient_id", "created_at");

-- CreateIndex
CREATE INDEX "device_push_tokens_owner_type_owner_id_is_active_idx" ON "device_push_tokens"("owner_type", "owner_id", "is_active");

-- AddForeignKey
ALTER TABLE "chat_rooms" ADD CONSTRAINT "chat_rooms_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coordinator_assignments" ADD CONSTRAINT "coordinator_assignments_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coordinator_assignments" ADD CONSTRAINT "coordinator_assignments_coordinator_id_fkey" FOREIGN KEY ("coordinator_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_memberships" ADD CONSTRAINT "room_memberships_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_memberships" ADD CONSTRAINT "room_memberships_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
