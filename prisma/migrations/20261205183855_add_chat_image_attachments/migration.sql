-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ChatMessageType" ADD VALUE 'IMAGE';
ALTER TYPE "ChatMessageType" ADD VALUE 'LOCATION';

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "attachment_key" VARCHAR(512),
ADD COLUMN     "attachment_mime" VARCHAR(128),
ADD COLUMN     "attachment_size" INTEGER;
