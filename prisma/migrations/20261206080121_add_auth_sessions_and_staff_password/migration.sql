-- CreateEnum
CREATE TYPE "AuthActorType" AS ENUM ('CUSTOMER', 'STAFF');

-- AlterTable
ALTER TABLE "staff" ADD COLUMN     "password_hash" TEXT;

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "actor_type" "AuthActorType" NOT NULL,
    "actor_id" UUID NOT NULL,
    "role" VARCHAR(32) NOT NULL,
    "refresh_token_hash" VARCHAR(128) NOT NULL,
    "device_id" VARCHAR(128),
    "user_agent" VARCHAR(255),
    "push_token_id" UUID,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "last_used_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ,
    "revoked_reason" VARCHAR(64),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_key" ON "auth_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_actor_type_actor_id_revoked_at_idx" ON "auth_sessions"("actor_type", "actor_id", "revoked_at");

-- CreateIndex
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");
