import crypto from 'crypto';
import sharp, { type Metadata } from 'sharp';
import { StaffAvatarUpdateResponse } from '@student-moving/shared';
import { prisma } from '../db/prisma';
import { getStorage } from '../storage';
import { validateImageMagicBytes } from './chat-media.service';
import { JobMutationError } from './job-mutation.service';

const MAX_PIXEL_DIMENSION = 6000;
const MAX_INPUT_PIXELS = MAX_PIXEL_DIMENSION * MAX_PIXEL_DIMENSION;
const AVATAR_SIZE_PX = 512;

export interface ProcessedAvatarImage {
  buffer: Buffer;
  mimeType: 'image/webp';
  fileSize: number;
  width: number;
  height: number;
}

interface StaffAvatarRow {
  id: string;
  avatarKey: string | null;
}

/**
 * Validates and normalizes an uploaded avatar image:
 * - Verifies magic bytes (JPEG/PNG/WebP) and pixel bounds against decompression bombs
 * - Auto-orients and strips EXIF/GPS metadata
 * - Center-crops to a 512x512 WebP image
 */
export async function processStaffAvatar(buffer: Buffer): Promise<ProcessedAvatarImage> {
  validateImageMagicBytes(buffer);

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new JobMutationError(
      400,
      'INVALID_IMAGE_FILE',
      'Không thể giải mã ảnh đại diện hoặc kích thước pixel vượt giới hạn.'
    );
  }

  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width > MAX_PIXEL_DIMENSION ||
    metadata.height > MAX_PIXEL_DIMENSION
  ) {
    throw new JobMutationError(
      400,
      'IMAGE_DIMENSIONS_EXCEEDED',
      `Kích thước ảnh vượt giới hạn tối đa ${MAX_PIXEL_DIMENSION}x${MAX_PIXEL_DIMENSION}px.`
    );
  }

  const result = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({
      width: AVATAR_SIZE_PX,
      height: AVATAR_SIZE_PX,
      fit: 'cover',
      position: 'centre',
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: result.data,
    mimeType: 'image/webp',
    fileSize: result.info.size,
    width: result.info.width,
    height: result.info.height,
  };
}

/**
 * Replaces the staff/coordinator avatar on storage and updates DB,
 * then best-effort deletes the previous avatar object.
 */
export async function updateStaffAvatar(
  staffId: string,
  fileBuffer: Buffer
): Promise<StaffAvatarUpdateResponse> {
  const existing = (await prisma.staff.findUnique({
    where: { id: staffId },
    select: { id: true, avatarKey: true } as Record<string, boolean>,
  })) as unknown as StaffAvatarRow | null;

  if (!existing) {
    throw new JobMutationError(404, 'STAFF_NOT_FOUND', 'Không tìm thấy hồ sơ nhân sự.');
  }

  const processed = await processStaffAvatar(fileBuffer);
  const newKey = `avatars/${staffId}/${crypto.randomUUID()}.webp`;
  const storage = getStorage();

  await storage.put(newKey, processed.buffer, processed.mimeType);

  try {
    await prisma.staff.update({
      where: { id: staffId },
      data: { avatarKey: newKey } as Record<string, unknown>,
    });
  } catch (err) {
    await storage.delete(newKey).catch(() => {});
    throw err;
  }

  if (existing.avatarKey && existing.avatarKey !== newKey) {
    await storage.delete(existing.avatarKey).catch((err) => {
      console.warn(`[avatar] Failed to delete old avatar '${existing.avatarKey}':`, err);
    });
  }

  return {
    avatarKey: newKey,
    mimeType: processed.mimeType,
    fileSize: processed.fileSize,
  };
}

/**
 * Clears the staff/coordinator avatar in DB and best-effort deletes the stored object.
 */
export async function deleteStaffAvatar(staffId: string): Promise<StaffAvatarUpdateResponse> {
  const existing = (await prisma.staff.findUnique({
    where: { id: staffId },
    select: { id: true, avatarKey: true } as Record<string, boolean>,
  })) as unknown as StaffAvatarRow | null;

  if (!existing) {
    throw new JobMutationError(404, 'STAFF_NOT_FOUND', 'Không tìm thấy hồ sơ nhân sự.');
  }

  if (existing.avatarKey) {
    await prisma.staff.update({
      where: { id: staffId },
      data: { avatarKey: null } as Record<string, unknown>,
    });

    await getStorage()
      .delete(existing.avatarKey)
      .catch((err) => {
        console.warn(`[avatar] Failed to delete avatar '${existing.avatarKey}':`, err);
      });
  }

  return {
    avatarKey: null,
    mimeType: null,
    fileSize: null,
  };
}
