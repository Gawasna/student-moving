import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export interface CapturePhotoOptions {
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
}

export interface PhotoResult {
  base64?: string;
  uri?: string;
  format: string;
}

export type CameraErrorCode =
  | 'CAMERA_CANCELLED'
  | 'CAMERA_PERMISSION_DENIED'
  | 'CAMERA_UNAVAILABLE';

export class CameraError extends Error {
  readonly code: CameraErrorCode;

  constructor(code: CameraErrorCode, message: string) {
    super(message);
    this.name = 'CameraError';
    this.code = code;
  }
}

export interface CameraPort {
  capturePhoto(options?: CapturePhotoOptions): Promise<PhotoResult>;
}

function classifyNativeCameraError(err: unknown): CameraError {
  if (err instanceof CameraError) {
    return err;
  }
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (lower.includes('cancel')) {
    return new CameraError('CAMERA_CANCELLED', 'User cancelled photo capture');
  }
  if (lower.includes('permission') || lower.includes('denied')) {
    return new CameraError('CAMERA_PERMISSION_DENIED', 'Camera permission denied');
  }
  return new CameraError('CAMERA_UNAVAILABLE', message || 'Camera unavailable');
}

export class CapacitorCameraAdapter implements CameraPort {
  async capturePhoto(options?: CapturePhotoOptions): Promise<PhotoResult> {
    try {
      const photo = await Camera.getPhoto({
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera,
        quality: options?.quality ?? 85,
        width: options?.maxWidth ?? 1920,
        height: options?.maxHeight ?? 1080,
        correctOrientation: true,
        allowEditing: false,
      });

      if (!photo.base64String && !photo.webPath && !photo.path) {
        throw new CameraError('CAMERA_UNAVAILABLE', 'No image data returned from camera');
      }

      return {
        base64: photo.base64String,
        uri: photo.webPath || photo.path,
        format: photo.format || 'jpeg',
      };
    } catch (err) {
      throw classifyNativeCameraError(err);
    }
  }
}

async function compressImageFile(
  file: File,
  options: Required<CapturePhotoOptions>
): Promise<PhotoResult> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const mime = file.type || 'image/jpeg';
    const format = mime.split('/')[1] || 'jpeg';
    return {
      base64: `data:${mime};base64,${btoa(binary)}`,
      format,
    };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      options.maxWidth / Math.max(1, bitmap.width),
      options.maxHeight / Math.max(1, bitmap.height)
    );
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new CameraError('CAMERA_UNAVAILABLE', 'Canvas 2D context unavailable');
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL('image/jpeg', Math.min(1, Math.max(0.1, options.quality / 100)));
    return {
      base64: dataUrl,
      format: 'jpeg',
    };
  } finally {
    bitmap.close();
  }
}

export class WebCameraAdapter implements CameraPort {
  async capturePhoto(options?: CapturePhotoOptions): Promise<PhotoResult> {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      throw new CameraError('CAMERA_UNAVAILABLE', 'Web camera requires a browser DOM environment');
    }

    const resolvedOptions: Required<CapturePhotoOptions> = {
      quality: options?.quality ?? 85,
      maxWidth: options?.maxWidth ?? 1920,
      maxHeight: options?.maxHeight ?? 1080,
    };

    return new Promise<PhotoResult>((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.style.display = 'none';

      let settled = false;
      const cleanup = () => {
        window.removeEventListener('focus', handleWindowFocus);
        input.remove();
      };

      const settleReject = (error: CameraError) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };

      const settleResolve = (result: PhotoResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      const handleWindowFocus = () => {
        setTimeout(() => {
          if (!settled && (!input.files || input.files.length === 0)) {
            settleReject(new CameraError('CAMERA_CANCELLED', 'User cancelled photo capture'));
          }
        }, 350);
      };

      input.addEventListener('cancel', () => {
        settleReject(new CameraError('CAMERA_CANCELLED', 'User cancelled photo capture'));
      });

      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) {
          settleReject(new CameraError('CAMERA_CANCELLED', 'No photo selected'));
          return;
        }
        try {
          const result = await compressImageFile(file, resolvedOptions);
          settleResolve(result);
        } catch (err) {
          settleReject(
            err instanceof CameraError
              ? err
              : new CameraError('CAMERA_UNAVAILABLE', err instanceof Error ? err.message : 'Failed to process photo')
          );
        }
      });

      document.body.appendChild(input);
      window.addEventListener('focus', handleWindowFocus, { once: true });
      input.click();
    });
  }
}

export function createCameraAdapter(): CameraPort {
  return Capacitor.isNativePlatform() ? new CapacitorCameraAdapter() : new WebCameraAdapter();
}
