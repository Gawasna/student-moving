import sharp, { type Metadata } from 'sharp';
import { JobMutationError } from './job-mutation.service';

const MAX_PIXEL_DIMENSION = 6000;
const MAX_INPUT_PIXELS = MAX_PIXEL_DIMENSION * MAX_PIXEL_DIMENSION;

export interface ProcessedChatImage {
  thumbBuffer: Buffer;
  fullBuffer: Buffer;
  mimeType: 'image/webp';
  thumbSize: number;
  fullSize: number;
  width: number;
  height: number;
}

export function validateImageMagicBytes(buffer: Buffer): 'jpeg' | 'png' | 'webp' {
  if (buffer.length < 12) {
    throw new JobMutationError(400, 'INVALID_IMAGE_FILE', 'Tệp ảnh không hợp lệ hoặc quá nhỏ.');
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  throw new JobMutationError(
    400,
    'INVALID_IMAGE_FILE',
    'Nội dung tệp không khớp định dạng ảnh JPEG, PNG hoặc WebP.'
  );
}

/**
 * Zero-trust server-side image processing:
 * - Validates magic bytes & pixel bounds (blocks decompression bombs)
 * - Strips EXIF/GPS metadata and auto-orients
 * - Produces both a strongly compressed dock thumbnail and a lossless full-res WebP
 */
export async function processChatImage(buffer: Buffer): Promise<ProcessedChatImage> {
  validateImageMagicBytes(buffer);

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new JobMutationError(
      400,
      'INVALID_IMAGE_FILE',
      'Không thể giải mã ảnh hoặc kích thước pixel vượt giới hạn.'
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

  const basePipeline = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();

  const [thumbBuffer, fullResult] = await Promise.all([
    basePipeline
      .clone()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 68 })
      .toBuffer(),
    basePipeline
      .clone()
      .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
      .webp({ lossless: true })
      .toBuffer({ resolveWithObject: true }),
  ]);

  return {
    thumbBuffer,
    fullBuffer: fullResult.data,
    mimeType: 'image/webp',
    thumbSize: thumbBuffer.length,
    fullSize: fullResult.info.size,
    width: fullResult.info.width,
    height: fullResult.info.height,
  };
}
