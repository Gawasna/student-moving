-- CreateTable
CREATE TABLE "field_media_assets" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "uploaded_by_staff_id" UUID,
    "storage_key" VARCHAR(512) NOT NULL,
    "category" VARCHAR(32) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size" BIGINT NOT NULL,
    "status" "ChatMediaStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ,
    "purged_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "field_media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "field_media_assets_storage_key_key" ON "field_media_assets"("storage_key");

-- CreateIndex
CREATE INDEX "field_media_assets_job_id_idx" ON "field_media_assets"("job_id");

-- CreateIndex
CREATE INDEX "field_media_assets_status_expires_at_idx" ON "field_media_assets"("status", "expires_at");
